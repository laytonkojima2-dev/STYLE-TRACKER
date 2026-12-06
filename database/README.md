# Style Tracker SQLite database

This is a local, file-based database for the early version of Style Tracker. It stores users, wardrobe pieces, events, and planned outfits.

## Create it

From the repository root, run:

```bash
mkdir -p data
sqlite3 data/style-tracker.db < database/schema.sql
```

The generated database file is intentionally ignored by Git. Use one database file per environment (for example, a separate one for production).

## Tables

- `users`: username, email, display details, and the optional Google OAuth `sub` identifier.
- `clothing_items`: a user's wardrobe pieces and optional image path.
- `events`: a user's calendar plans.
- `event_clothing_items`: links clothes to an event's planned outfit.

## Important for Google login

SQLite is the database, not the login provider. Google authentication needs a backend server to complete the OAuth flow safely. When it is added, have the server upsert the user using Google’s immutable `sub` value in `users.google_sub`; do not use an email address as the account identifier.

Also enable foreign keys for every SQLite connection:

```sql
PRAGMA foreign_keys = ON;
```
