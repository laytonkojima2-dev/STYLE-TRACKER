# STYLE-TRACKER

Style Tracker is a personal wardrobe and event-planning app.

## Database

The local SQLite schema and setup instructions are in [database/README.md](database/README.md). It supports usernames, future Google account identifiers, wardrobes, events, and planned outfits.

## Run locally

Start the API in one terminal (setup details are in [backend/README.md](backend/README.md)):

```bash
.venv/bin/uvicorn backend.main:app --reload --port 8000
```

Then start the frontend in another:

```bash
cd frontend
npm install
npm run dev
```

In development, Vite forwards `/api` requests to FastAPI on port 8000, so the browser only needs to reach the frontend port. To use a separately hosted API, set `VITE_API_URL` in `frontend/.env.local`.
