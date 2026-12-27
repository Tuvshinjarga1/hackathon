CREATE TABLE IF NOT EXISTS makers (
  id          INTEGER PRIMARY KEY,
  key         TEXT NOT NULL UNIQUE,          -- the maker's private link
  name        TEXT NOT NULL,
  place       TEXT NOT NULL,                 -- code from src/catalog.js
  soum        TEXT NOT NULL DEFAULT '',
  craft       TEXT NOT NULL,                 -- code from src/catalog.js
  since_year  INTEGER,
  contact     TEXT NOT NULL,                 -- private: never shown on a public page
  tamga       TEXT NOT NULL UNIQUE,
  is_sample   INTEGER NOT NULL DEFAULT 0,    -- demo data, left out of the pilot numbers
  consent_at  TEXT NOT NULL,
  consent_version TEXT NOT NULL,             -- which wording the maker agreed to, see src/views.js
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blobs (
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL,
  data        BLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
  id          INTEGER PRIMARY KEY,
  maker_id    INTEGER NOT NULL REFERENCES makers(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  story       TEXT NOT NULL,
  material    TEXT NOT NULL,                 -- code from src/catalog.js
  hours       REAL,
  price       INTEGER,                       -- MNT
  photo_id    TEXT REFERENCES blobs(id) ON DELETE SET NULL,
  audio_id    TEXT REFERENCES blobs(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS texts (
  item_id     INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  lang        TEXT NOT NULL,
  title       TEXT NOT NULL,
  story       TEXT NOT NULL,
  source      TEXT NOT NULL CHECK (source IN ('ai', 'human')),
  PRIMARY KEY (item_id, lang)
);

CREATE TABLE IF NOT EXISTS tags (
  code        TEXT PRIMARY KEY,              -- printed as a QR code on the outside
  item_id     INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  pin         TEXT NOT NULL,                 -- printed on the folded inside
  pin_fails   INTEGER NOT NULL DEFAULT 0,
  scans       INTEGER NOT NULL DEFAULT 0,
  plays       INTEGER NOT NULL DEFAULT 0,
  claimed_at  TEXT,
  owner_name  TEXT,
  owner_city  TEXT,
  owner_km    INTEGER,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tags_item ON tags(item_id);

CREATE TABLE IF NOT EXISTS notes (
  id          INTEGER PRIMARY KEY,
  tag_code    TEXT NOT NULL REFERENCES tags(code) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('thanks', 'order', 'alert')),
  body        TEXT NOT NULL,                 -- Mongolian when it came from a ready phrase
  name        TEXT NOT NULL DEFAULT '',
  contact     TEXT NOT NULL DEFAULT '',      -- shown to the maker only
  lang        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notes_tag ON notes(tag_code);
