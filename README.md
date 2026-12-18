# STYLE-TRACKER

Style Tracker is a personal wardrobe and event-planning app.

## Database

The local SQLite schema and setup instructions are in [database/README.md](database/README.md). It supports usernames, future Google account identifiers, wardrobes, events, and planned outfits.

## Run locally

Set up the API environment once from the repository root:

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
```

Then start the app:

```bash
cd frontend
npm install
npm run dev
```

`npm run dev` starts the frontend and API together. Open the frontend URL printed by Vite. It forwards `/api` requests to FastAPI on port 8000.

To run the frontend with an API you started separately, use `npm run dev:frontend`. For a separately hosted API, set `VITE_API_URL` in `frontend/.env.local`. See the [backend README](backend/README.md) for outfit suggestion setup.

## Google Calendar

The planner can import Google Calendar events and publish your planned outfits with closet photos to a separate Google calendar. Follow the [Google Calendar setup instructions](backend/README.md#google-calendar) to enable **Connect Google Calendar** in the planner.
