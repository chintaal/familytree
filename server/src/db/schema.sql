-- Frozen version 1 baseline (also upgrades unversioned workbook databases).
-- Source-of-truth columns are modeled; everything Excel computes is derived at query/export time.

CREATE TABLE IF NOT EXISTS person (
  id              INTEGER PRIMARY KEY,
  pid             TEXT UNIQUE NOT NULL,            -- external id "P0001" (preserved for round-trip)
  sort_order      INTEGER,                         -- Data col A
  name            TEXT NOT NULL,
  gender          TEXT NOT NULL DEFAULT 'U' CHECK (gender IN ('M','F','U')),
  dob             TEXT,                            -- ISO/partial date; null when unknown
  father_pid      TEXT REFERENCES person(pid),     -- null when DNA/unknown
  mother_pid      TEXT REFERENCES person(pid),
  spouse_pid      TEXT REFERENCES person(pid),     -- primary spouse (full set in marriage)
  sibling_number  INTEGER,
  identity        INTEGER,                         -- bool (Yes/No)
  alive           INTEGER,                         -- bool (Yes/No)
  whose_side      TEXT,                            -- branch tag: DP / BVA / ...
  place           TEXT,
  comment         TEXT,
  raw_json        TEXT                             -- original Data row, lossless export fallback
);

CREATE INDEX IF NOT EXISTS idx_person_father ON person(father_pid);
CREATE INDEX IF NOT EXISTS idx_person_mother ON person(mother_pid);
CREATE INDEX IF NOT EXISTS idx_person_spouse ON person(spouse_pid);
CREATE INDEX IF NOT EXISTS idx_person_side   ON person(whose_side);
CREATE INDEX IF NOT EXISTS idx_person_name   ON person(name);

CREATE TABLE IF NOT EXISTS marriage (
  id          INTEGER PRIMARY KEY,
  partner_a   TEXT NOT NULL REFERENCES person(pid),
  partner_b   TEXT NOT NULL REFERENCES person(pid),
  is_primary  INTEGER NOT NULL DEFAULT 1,
  m_date      TEXT,
  m_place     TEXT,
  status      TEXT,
  UNIQUE (partner_a, partner_b)
);

CREATE TABLE IF NOT EXISTS media (
  id      INTEGER PRIMARY KEY,
  pid     TEXT NOT NULL REFERENCES person(pid),
  path    TEXT NOT NULL,
  kind    TEXT,
  caption TEXT
);

CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- Original workbook bytes, kept so export can reproduce a faithful .xlsm (macros + all sheets).
CREATE TABLE IF NOT EXISTS source_template (
  id          INTEGER PRIMARY KEY,
  filename    TEXT,
  bytes       BLOB,
  imported_at TEXT
);

CREATE TABLE IF NOT EXISTS import_run (
  id            INTEGER PRIMARY KEY,
  at            TEXT,
  persons       INTEGER,
  warnings_json TEXT
);

-- Immutable file content is shared by attachments and retained undo states.
CREATE TABLE IF NOT EXISTS file_blob (
  hash TEXT PRIMARY KEY,
  bytes BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS attachment (
  id TEXT PRIMARY KEY,
  pid TEXT NOT NULL REFERENCES person(pid),
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  hash TEXT NOT NULL REFERENCES file_blob(hash),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachment_pid ON attachment(pid);
CREATE TABLE IF NOT EXISTS place_location (
  place TEXT PRIMARY KEY,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS change_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  summary TEXT NOT NULL,
  snapshot BLOB NOT NULL
);
