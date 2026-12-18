# Style Tracker API

Run from the repository root:

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn backend.main:app --reload --port 8000
```

The API creates the SQLite database from the existing schema if needed. It currently uses one local demo user; replace that with authenticated user resolution when login is added. API docs: `http://localhost:8000/docs`.

## AI outfit suggestions

Create an [OpenAI API key](https://platform.openai.com/api-keys) for an API project with billing or available credits. Install the backend requirements above and set `OPENAI_API_KEY` in the Git-ignored `backend/.env` file. The backend reads this file at startup. Restart the API using the command above after editing the file. An environment variable set when starting the API takes precedence over the value in the file.

In Style Tracker, add pieces to your closet, create or select a calendar event, and click **Suggest an outfit**. Review the pieces before clicking **Use this outfit**, which replaces the event’s planned pieces.

`POST /api/events/{event_id}/outfit-suggestion` looks up the event and closet on the server. It sends the event title and the ID, name, category, and color of each piece available under the calendar’s weekly repeat rules. Outfit generation uses text details only. The default model is GPT-6 Luna (`gpt-6-luna`), which can be overridden with the backend environment variable `OPENAI_OUTFIT_MODEL`. Keep `OPENAI_API_KEY` out of frontend configuration and source control.

## Google Calendar

1. In [Google Cloud Console](https://console.cloud.google.com/), enable the Google Calendar API and Google Drive API. Configure the [Google OAuth consent screen and a Web application client](https://developers.google.com/identity/protocols/oauth2/web-server). If the consent screen is in Testing, add your Google account as a test user.
2. Register `http://localhost:5173/api/google-calendar/callback` as an authorized redirect URI and add these settings to the Git-ignored `backend/.env`:

   ```dotenv
   GOOGLE_CLIENT_ID=your-web-client-id
   GOOGLE_CLIENT_SECRET=your-web-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:5173/api/google-calendar/callback
   ```

3. Restart the backend and open the app on `http://localhost:5173`. In **Planner**, click **Connect Google Calendar** and grant Calendar and Drive access. In Codespaces, use the forwarded port 5173 URL with `/api/google-calendar/callback` appended as the authorized redirect URI and `GOOGLE_REDIRECT_URI`. The callback must use the same origin you open in your browser.

The planner refreshes the displayed month when opened, when you navigate to another month, and once per minute while it’s open. **Sync now** refreshes it immediately. Events from calendars you can read, including individual recurring occurrences, can each have an outfit. Make schedule changes in Google Calendar.

Outfit saves sync while the planner is open. Upcoming and past outfits saved in Style Tracker appear on the separate **Style Tracker Outfits** calendar at the original event’s time. The first upload creates the calendar. Outfit events contain the planned pieces and attach supported closet photos from your private Google Drive. Imported Google events and guest invitations are left untouched. Disconnect removes the local Google credentials. Previously uploaded events and files remain in your Google account.

This integration uses the app’s existing single-user local database. Keep the backend and SQLite database private. Use the same app origin for the frontend and the Google Calendar API routes, and use HTTPS on a remote host. Google access is linked to the browser that completed consent.
