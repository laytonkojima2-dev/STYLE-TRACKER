-- Style Tracker local SQLite schema.
-- Apply with: sqlite3 data/style-tracker.db < database/schema.sql
-- Your application must enable foreign keys for every connection:
-- PRAGMA foreign_keys = ON;

pragma foreign_keys = on;

create table if not exists users (
  id text primary key not null default (lower(hex(randomblob(16)))),
  -- The `sub` value returned by Google OAuth. It is added when Google sign-in
  -- is connected; email/password users could leave it null in the future.
  google_sub text unique,
  email text not null collate nocase unique,
  username text not null collate nocase unique,
  display_name text,
  avatar_url text,
  created_at text not null default current_timestamp,
  updated_at text not null default current_timestamp,
  constraint users_username_length check (length(username) between 3 and 30),
  constraint users_username_format check (username glob '[A-Za-z0-9_]*'
    and username not glob '*[^A-Za-z0-9_]*')
);

create table if not exists clothing_items (
  id text primary key not null default (lower(hex(randomblob(16)))),
  user_id text not null references users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  category text not null check (category in (
    'Tops', 'Bottoms', 'Dresses', 'Outerwear', 'Shoes', 'Accessories'
  )),
  clothing_type text,
  color text,
  icon text,
  -- Store a relative file path or object URL, never image bytes in SQLite.
  image_path text,
  notes text,
  created_at text not null default current_timestamp,
  updated_at text not null default current_timestamp
);

create index if not exists clothing_items_user_id_idx on clothing_items(user_id);

create table if not exists events (
  id text primary key not null default (lower(hex(randomblob(16)))),
  user_id text not null references users(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  -- ISO date, e.g. 2026-09-14.
  event_date text not null check (date(event_date) is not null),
  -- ISO-8601 timestamps are optional for all-day events.
  starts_at text,
  ends_at text,
  location text,
  notes text,
  created_at text not null default current_timestamp,
  updated_at text not null default current_timestamp,
  constraint events_time_order check (ends_at is null or starts_at is null or ends_at >= starts_at)
);

create index if not exists events_user_date_idx on events(user_id, event_date);

-- A planned outfit: one event can contain many pieces, and a piece can be
-- included in many event outfits.
create table if not exists event_clothing_items (
  event_id text not null references events(id) on delete cascade,
  clothing_item_id text not null references clothing_items(id) on delete cascade,
  created_at text not null default current_timestamp,
  primary key (event_id, clothing_item_id)
);

create index if not exists event_clothing_items_clothing_item_id_idx
  on event_clothing_items(clothing_item_id);

create trigger if not exists users_set_updated_at
after update on users for each row
begin
  update users set updated_at = current_timestamp where id = old.id;
end;

create trigger if not exists clothing_items_set_updated_at
after update on clothing_items for each row
begin
  update clothing_items set updated_at = current_timestamp where id = old.id;
end;

create trigger if not exists events_set_updated_at
after update on events for each row
begin
  update events set updated_at = current_timestamp where id = old.id;
end;

create table if not exists google_calendar_connections (
  account_id text primary key,
  session_hash text unique,
  refresh_token text not null,
  outfit_calendar_id text
);

create table if not exists google_calendar_events (
  event_id text primary key references events(id) on delete cascade,
  account_id text not null references google_calendar_connections(account_id),
  calendar_id text not null,
  remote_id text not null,
  end_date text not null,
  event_url text,
  schedule text not null,
  active integer not null default 1,
  unique (account_id, calendar_id, remote_id)
);

create table if not exists google_calendar_exports (
  account_id text not null references google_calendar_connections(account_id),
  event_id text not null,
  remote_id text not null,
  fingerprint text,
  primary key (account_id, event_id)
);

create table if not exists google_calendar_photos (
  account_id text not null references google_calendar_connections(account_id),
  fingerprint text not null,
  file_id text not null,
  file_url text,
  primary key (account_id, fingerprint)
);
