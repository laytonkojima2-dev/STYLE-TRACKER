# Style Tracker API

Run from the repository root:

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn backend.main:app --reload --port 8000
```

The API creates the SQLite database from the existing schema if needed. It currently uses one local demo user; replace that with authenticated user resolution when login is added. API docs: `http://localhost:8000/docs`.

## AI outfit suggestions

Create an [OpenAI API key](https://platform.openai.com/api-keys) for an API project with billing or available credits. Install the backend requirements above and set `OPENAI_API_KEY` in the Git-ignored `backend/.env` file. Start the backend from the repository root:

```bash
.venv/bin/uvicorn backend.main:app --reload --port 8000 --env-file backend/.env
```

In Style Tracker, add pieces to your closet, create or select a calendar event, and click **Suggest an outfit**. Review the pieces before clicking **Use this outfit**, which replaces the event’s planned pieces.

`POST /api/events/{event_id}/outfit-suggestion` looks up the event and closet on the server. It sends the event title and the ID, name, category, and color of each piece available under the calendar’s weekly repeat rules. Outfit generation uses text details only. The default model is GPT-6 Luna (`gpt-6-luna`), which can be overridden with the backend environment variable `OPENAI_OUTFIT_MODEL`. Keep `OPENAI_API_KEY` out of frontend configuration and source control.
