CREATE TABLE photo_detail (
  attachment_id TEXT PRIMARY KEY REFERENCES attachment(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  photographer TEXT NOT NULL DEFAULT '',
  taken TEXT NOT NULL DEFAULT '',
  scanned TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  rights TEXT NOT NULL DEFAULT ''
);
CREATE TABLE photo_album (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL UNIQUE COLLATE NOCASE
);
CREATE TABLE photo_album_item (
  album_id TEXT NOT NULL REFERENCES photo_album(id) ON DELETE CASCADE,
  attachment_id TEXT NOT NULL REFERENCES attachment(id) ON DELETE CASCADE,
  PRIMARY KEY (album_id, attachment_id)
);
CREATE INDEX photo_album_attachment ON photo_album_item(attachment_id);
CREATE TABLE photo_tag (
  id TEXT PRIMARY KEY,
  attachment_id TEXT NOT NULL REFERENCES attachment(id) ON DELETE CASCADE,
  pid TEXT REFERENCES person(pid) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('identified','unidentified','disputed')),
  rect TEXT
);
CREATE UNIQUE INDEX photo_subject ON photo_tag(attachment_id, pid) WHERE pid IS NOT NULL;
CREATE INDEX photo_tag_person ON photo_tag(pid);
CREATE TABLE photo_event (
  attachment_id TEXT NOT NULL REFERENCES attachment(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES life_event(id) ON DELETE CASCADE,
  PRIMARY KEY (attachment_id,event_id)
);
CREATE TABLE person_portrait (
  pid TEXT PRIMARY KEY REFERENCES person(pid) ON DELETE CASCADE,
  attachment_id TEXT NOT NULL REFERENCES attachment(id) ON DELETE CASCADE,
  crop TEXT
);
