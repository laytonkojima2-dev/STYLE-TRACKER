"""Google OAuth and on-demand Calendar sync for the local Planner."""

import base64
import binascii
import hashlib
import html
import json
import logging
import os
import secrets
import sqlite3
from datetime import date, datetime, time, timedelta
from threading import Lock
from urllib.parse import quote, urlencode, urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from fastapi import HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

CALENDAR = "https://www.googleapis.com/calendar/v3"
DRIVE = "https://www.googleapis.com/drive/v3"
TOKEN = "https://oauth2.googleapis.com/token"
SCOPES = {
    "openid",
    "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    "https://www.googleapis.com/auth/calendar.events.readonly",
    "https://www.googleapis.com/auth/calendar.app.created",
    "https://www.googleapis.com/auth/drive.file",
}
SESSION = "style_google_session"
OAUTH = "style_google_oauth"
LOCK = Lock()
LOGGER = logging.getLogger(__name__)


class SyncMonth(BaseModel):
    month: date
    timezone: str


def config():
    return tuple(os.getenv(key) for key in (
        "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"
    ))


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def account(connection, request):
    session = request.cookies.get(SESSION)
    if session:
        return connection.execute(
            "SELECT * FROM google_calendar_connections WHERE session_hash=?",
            (digest(session),),
        ).fetchone()


def account_id(connection, request):
    linked = account(connection, request)
    return linked["account_id"] if linked else None


def connect():
    client_id, secret, callback = config()
    if not all((client_id, secret, callback)):
        raise HTTPException(503, "Google Calendar setup is required on the backend.")
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    query = urlencode({
        "client_id": client_id, "redirect_uri": callback, "response_type": "code",
        "access_type": "offline", "prompt": "consent select_account",
        "scope": " ".join(sorted(SCOPES)), "state": state,
        "code_challenge": challenge, "code_challenge_method": "S256",
    })
    response = RedirectResponse(f"https://accounts.google.com/o/oauth2/v2/auth?{query}")
    response.set_cookie(OAUTH, f"{state}.{verifier}", max_age=600,
                        httponly=True, secure=callback.startswith("https://"), samesite="lax")
    return response


def oauth_callback(database, request, code, state):
    client_id, secret, callback = config()
    if not all((client_id, secret, callback)):
        raise HTTPException(503, "Google Calendar setup is required on the backend.")
    expected, _, verifier = request.cookies.get(OAUTH, "").partition(".")
    origin = urlsplit(callback)
    response = RedirectResponse(f"{origin.scheme}://{origin.netloc}/?google=connected#planner", 303)
    try:
        if not code or not state or not expected or not secrets.compare_digest(state, expected):
            raise ValueError("Invalid Google consent response")
        with httpx.Client(timeout=15) as client:
            token = client.post(TOKEN, data={
                "code": code, "client_id": client_id, "client_secret": secret,
                "redirect_uri": callback, "grant_type": "authorization_code", "code_verifier": verifier,
            }).raise_for_status().json()
            if not SCOPES.issubset(token.get("scope", "").split()) or not token.get("refresh_token"):
                raise ValueError("Required Google permissions were not granted")
            identity = client.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {token['access_token']}"},
            ).raise_for_status().json()
        session = secrets.token_urlsafe(32)
        with LOCK, database() as connection:
            previous = account_id(connection, request)
            if previous and previous != identity["sub"]:
                connection.execute("UPDATE google_calendar_connections SET session_hash=NULL WHERE account_id=?", (previous,))
            connection.execute(
                """INSERT INTO google_calendar_connections (account_id, session_hash, refresh_token)
                   VALUES (?, ?, ?) ON CONFLICT(account_id) DO UPDATE SET
                   session_hash=excluded.session_hash, refresh_token=excluded.refresh_token""",
                (identity["sub"], digest(session), token["refresh_token"]),
            )
        response.set_cookie(SESSION, session, httponly=True, secure=origin.scheme == "https",
                            samesite="lax", max_age=365 * 24 * 60 * 60)
    except (httpx.HTTPError, ValueError, KeyError):
        response.headers["location"] = f"{origin.scheme}://{origin.netloc}/?google=error#planner"
    response.delete_cookie(OAUTH, secure=origin.scheme == "https", httponly=True, samesite="lax")
    return response


def pages(client, url, key, **params):
    while True:
        result = client.get(url, params=params).raise_for_status().json()
        yield from result.get(key, [])
        if not result.get("nextPageToken"):
            return
        params["pageToken"] = result["nextPageToken"]


def endpoint(calendar_id):
    return f"{CALENDAR}/calendars/{quote(calendar_id, safe='')}/events"


def local_span(event, zone):
    start, end = event["start"], event["end"]
    if "date" in start:
        return start["date"], end["date"]
    starts = datetime.fromisoformat(start["dateTime"]).astimezone(zone)
    ends = datetime.fromisoformat(end["dateTime"]).astimezone(zone)
    last_day = (ends - timedelta(microseconds=1)).date()
    return starts.date().isoformat(), (max(starts.date(), last_day) + timedelta(days=1)).isoformat()


def import_events(client, connection, linked, user_id, start, end, zone):
    owner = linked["account_id"]
    calendars = {
        entry["id"] for entry in pages(client, f"{CALENDAR}/users/me/calendarList", "items", minAccessRole="reader", showHidden="true")
        if entry["id"] != linked["outfit_calendar_id"]
    }
    seen = set()
    incoming = []
    for calendar_id in sorted(calendars):
        for event in pages(
            client, endpoint(calendar_id), "items", singleEvents="true",
            timeMin=datetime.combine(start, time.min, zone).isoformat(),
            timeMax=datetime.combine(end, time.min, zone).isoformat(), timeZone=zone.key,
        ):
            if event.get("status") != "cancelled" and event.get("start") and event.get("end"):
                incoming.append((calendar_id, event))
                seen.add((calendar_id, event["id"]))

    # An event missing from the current month may have moved to another month.
    missing = connection.execute(
        """SELECT g.* FROM google_calendar_events g JOIN events e ON e.id=g.event_id
           WHERE g.account_id=? AND g.active AND e.event_date<? AND g.end_date>?""",
        (owner, end.isoformat(), start.isoformat()),
    ).fetchall()
    inactive = []
    for row in missing:
        key = (row["calendar_id"], row["remote_id"])
        if key in seen:
            continue
        if key[0] in calendars:
            response = client.get(f"{endpoint(key[0])}/{quote(key[1], safe='')}")
            if response.status_code not in (404, 410):
                event = response.raise_for_status().json()
                if event.get("status") != "cancelled" and event.get("start") and event.get("end"):
                    incoming.append((key[0], event))
                    continue
        inactive.append(row["event_id"])

    for calendar_id, event in incoming:
        first_day, end_date = local_span(event, zone)
        title = (event.get("summary") or "").strip() or "Busy"
        current = connection.execute(
            """SELECT event_id FROM google_calendar_events
               WHERE account_id=? AND calendar_id=? AND remote_id=?""",
            (owner, calendar_id, event["id"]),
        ).fetchone()
        if current:
            local_id = current["event_id"]
            connection.execute(
                "UPDATE events SET title=?, event_date=? WHERE id=? AND (title<>? OR event_date<>?)",
                (title, first_day, local_id, title, first_day),
            )
        else:
            local_id = connection.execute(
                "INSERT INTO events (user_id, title, event_date) VALUES (?, ?, ?) RETURNING id",
                (user_id, title, first_day),
            ).fetchone()[0]
        link = event.get("htmlLink", "")
        schedule = json.dumps({key: event[key] for key in ("start", "end")})
        connection.execute(
            """INSERT INTO google_calendar_events
               (event_id, account_id, calendar_id, remote_id, end_date, event_url, schedule)
               VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(event_id) DO UPDATE SET
               end_date=excluded.end_date, event_url=excluded.event_url, schedule=excluded.schedule, active=1""",
            (local_id, owner, calendar_id, event["id"], end_date,
             link if link.startswith(("https://www.google.com/calendar/", "https://calendar.google.com/calendar/")) else None, schedule),
        )
    connection.executemany("UPDATE google_calendar_events SET active=0 WHERE event_id=?", [(item,) for item in inactive])
    connection.commit()


def photo_attachment(client, connection, owner, name, image_path):
    if not image_path or not image_path.startswith("data:image/"):
        return None
    header, _, encoded = image_path.partition(",")
    mime, _, encoding = header.removeprefix("data:").partition(";")
    if encoding != "base64" or mime not in {
        "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif",
        "image/heic", "image/heif", "image/bmp", "image/tiff",
    }:
        return None
    try:
        content = base64.b64decode(encoded, validate=True)
    except binascii.Error:
        return None
    if not content:
        return None
    fingerprint = hashlib.sha256(mime.encode() + b"\0" + content).hexdigest()
    saved = connection.execute(
        "SELECT file_id, file_url FROM google_calendar_photos WHERE account_id=? AND fingerprint=?",
        (owner, fingerprint),
    ).fetchone()
    if saved and saved["file_url"]:
        return {"fileUrl": saved["file_url"], "title": name, "mimeType": mime}
    if saved:
        file_id = saved["file_id"]
    else:
        file_id = client.get(f"{DRIVE}/files/generateIds", params={"count": 1}).raise_for_status().json()["ids"][0]
        connection.execute(
            "INSERT INTO google_calendar_photos (account_id, fingerprint, file_id) VALUES (?, ?, ?)",
            (owner, fingerprint, file_id),
        )
        connection.commit()
    boundary = secrets.token_hex(24)
    metadata = json.dumps({"id": file_id, "name": name, "mimeType": mime}).encode()
    body = (
        f"--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".encode()
        + metadata + f"\r\n--{boundary}\r\nContent-Type: {mime}\r\n\r\n".encode()
        + content + f"\r\n--{boundary}--\r\n".encode()
    )
    response = client.post(
        "https://www.googleapis.com/upload/drive/v3/files",
        params={"uploadType": "multipart", "fields": "id,webViewLink"},
        headers={"Content-Type": f"multipart/related; boundary={boundary}"},
        content=body,
    )
    if response.status_code == 409:
        response = client.get(f"{DRIVE}/files/{quote(file_id, safe='')}", params={"fields": "webViewLink"})
    file_url = response.raise_for_status().json().get("webViewLink") or f"https://drive.google.com/open?id={file_id}"
    connection.execute(
        "UPDATE google_calendar_photos SET file_url=? WHERE account_id=? AND fingerprint=?",
        (file_url, owner, fingerprint),
    )
    connection.commit()
    return {"fileUrl": file_url, "title": name, "mimeType": mime}


def export_outfits(client, connection, linked, user_id):
    owner = linked["account_id"]
    outfits = connection.execute(
        """SELECT e.id, e.title, e.event_date, g.schedule, g.event_url
           FROM events e LEFT JOIN google_calendar_events g ON g.event_id=e.id
           WHERE e.user_id=? AND (g.event_id IS NULL OR (g.account_id=? AND g.active))
             AND EXISTS (SELECT 1 FROM event_clothing_items WHERE event_id=e.id)
           ORDER BY e.event_date, e.id""",
        (user_id, owner),
    ).fetchall()
    exports = {row["event_id"]: row for row in connection.execute(
        "SELECT * FROM google_calendar_exports WHERE account_id=?", (owner,),
    )}
    calendar_id = linked["outfit_calendar_id"]
    if not calendar_id and not outfits:
        return
    if not calendar_id:
        calendar_id = client.post(f"{CALENDAR}/calendars", json={
            "summary": "Style Tracker Outfits",
            "description": "Outfits planned in Style Tracker.",
        }).raise_for_status().json()["id"]
        connection.execute(
            "UPDATE google_calendar_connections SET outfit_calendar_id=? WHERE account_id=?", (calendar_id, owner),
        )
        connection.commit()
    url = endpoint(calendar_id)
    for outfit in outfits:
        event_id = outfit["id"]
        previous = exports.pop(event_id, None)
        items = [dict(item) for item in connection.execute(
            """SELECT c.name, c.category, c.color, c.image_path
               FROM event_clothing_items ec JOIN clothing_items c ON c.id=ec.clothing_item_id
               WHERE ec.event_id=? ORDER BY ec.rowid""", (event_id,),
        )]
        fingerprint = digest(json.dumps([dict(outfit), items], sort_keys=True))
        if previous and previous["fingerprint"] == fingerprint:
            continue
        day = date.fromisoformat(outfit["event_date"])
        schedule = json.loads(outfit["schedule"]) if outfit["schedule"] else {
            "start": {"date": day.isoformat()}, "end": {"date": (day + timedelta(days=1)).isoformat()},
        }
        description = ["<b>Planned outfit</b>", "<ul>"]
        attachments = {}
        for item in items:
            label = f"{item['name']} ({item['color'] or item['category']})"
            description.append(f"<li>{html.escape(label)}</li>")
            attachment = photo_attachment(client, connection, owner, item["name"], item["image_path"])
            if attachment:
                attachments[attachment["fileUrl"]] = attachment
        description.append("</ul>")
        if outfit["event_url"]:
            description.append(f'<a href="{html.escape(outfit["event_url"], quote=True)}">Original Google Calendar event</a>')
        payload = {
            **schedule, "summary": f"Outfit · {outfit['title']}", "description": "".join(description),
            "visibility": "private", "transparency": "transparent", "attachments": list(attachments.values())[:25],
        }
        params = {"supportsAttachments": "true"}
        remote_id = previous["remote_id"] if previous else secrets.token_hex(16)
        if not previous:
            connection.execute("INSERT INTO google_calendar_exports VALUES (?, ?, ?, NULL)", (owner, event_id, remote_id))
            connection.commit()
        response = client.patch(f"{url}/{remote_id}", params=params, json=payload) if previous else None
        if response is None or response.status_code in (404, 410):
            response = client.post(url, params=params, json={**payload, "id": remote_id})
            if response.status_code == 409:
                response = client.patch(f"{url}/{remote_id}", params=params, json=payload)
                if response.status_code in (404, 410):
                    remote_id = secrets.token_hex(16)
                    connection.execute(
                        "UPDATE google_calendar_exports SET remote_id=?, fingerprint=NULL WHERE account_id=? AND event_id=?",
                        (remote_id, owner, event_id),
                    )
                    connection.commit()
                    response = client.post(url, params=params, json={**payload, "id": remote_id})
        response.raise_for_status()
        connection.execute(
            "UPDATE google_calendar_exports SET fingerprint=? WHERE account_id=? AND event_id=?",
            (fingerprint, owner, event_id),
        )
        connection.commit()
    for event_id, previous in exports.items():
        response = client.delete(f"{url}/{previous['remote_id']}")
        if response.status_code not in (404, 410):
            response.raise_for_status()
        connection.execute("DELETE FROM google_calendar_exports WHERE account_id=? AND event_id=?", (owner, event_id))
        connection.commit()


def sync(connection, linked, user_id, window):
    client_id, secret, _ = config()
    if not client_id or not secret:
        raise HTTPException(503, "Google Calendar setup is required on the backend.")
    try:
        zone = ZoneInfo(window.timezone)
        start = window.month.replace(day=1)
        end = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
    except (ZoneInfoNotFoundError, ValueError, OverflowError) as error:
        raise HTTPException(422, "Choose a valid calendar month and time zone.") from error
    with httpx.Client(timeout=15) as client:
        try:
            token = client.post(TOKEN, data={
                "refresh_token": linked["refresh_token"], "client_id": client_id,
                "client_secret": secret, "grant_type": "refresh_token",
            })
            if token.status_code == 400 and token.json().get("error") == "invalid_grant":
                raise HTTPException(401, "Your Google permission expired. Reconnect Google Calendar.")
            client.headers["Authorization"] = f"Bearer {token.raise_for_status().json()['access_token']}"
            import_events(client, connection, linked, user_id, start, end, zone)
        except (httpx.HTTPError, ValueError, KeyError) as error:
            raise HTTPException(502, "Couldn’t import Google Calendar events. Try syncing again.") from error
        try:
            export_outfits(client, connection, linked, user_id)
        except (httpx.HTTPError, ValueError, KeyError) as error:
            status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else type(error).__name__
            LOGGER.warning("Google outfit export pending (%s)", status)
            return "Google events were imported. Outfit uploads are pending. Use Sync now to retry."
    return None
