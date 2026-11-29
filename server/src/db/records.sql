CREATE TABLE field_definition (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK(kind IN ('text','longText','number','date','boolean','choice'))
);
CREATE TABLE field_option (
  field_id TEXT NOT NULL REFERENCES field_definition(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  label TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY(field_id,id),
  UNIQUE(field_id,position)
);
CREATE TABLE person_field_value (
  pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  field_id TEXT NOT NULL REFERENCES field_definition(id) ON DELETE CASCADE,
  scalar TEXT CHECK(scalar IS NULL OR (json_valid(scalar) AND json_type(scalar) IN ('text','integer','real','true','false'))),
  option_id TEXT,
  PRIMARY KEY(pid,field_id),
  FOREIGN KEY(field_id,option_id) REFERENCES field_option(field_id,id),
  CHECK((option_id IS NULL) != (scalar IS NULL))
);
CREATE INDEX field_people ON person_field_value(field_id,pid);

CREATE TABLE person_name (
  id TEXT PRIMARY KEY NOT NULL,
  pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  language TEXT NOT NULL,
  script TEXT NOT NULL,
  used_from TEXT NOT NULL,
  used_until TEXT NOT NULL
);
CREATE INDEX aliases_by_pid ON person_name(pid);
CREATE INDEX aliases_by_name ON person_name(name COLLATE NOCASE);
CREATE TABLE life_event (
  id TEXT PRIMARY KEY NOT NULL,
  pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  place TEXT NOT NULL,
  description TEXT NOT NULL,
  preference_reason TEXT NOT NULL,
  preferred INTEGER NOT NULL CHECK(preferred IN (0,1))
);
CREATE INDEX events_by_pid ON life_event(pid);
CREATE UNIQUE INDEX preferred_event ON life_event(pid,kind) WHERE preferred=1;
CREATE TABLE event_participant (
  event_id TEXT NOT NULL REFERENCES life_event(id) ON DELETE CASCADE,
  pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  role TEXT NOT NULL,
  PRIMARY KEY(event_id,pid)
);
CREATE INDEX event_participants_by_pid ON event_participant(pid);
CREATE TABLE event_evidence (
  event_id TEXT NOT NULL REFERENCES life_event(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES genealogy_source(id) ON DELETE CASCADE,
  locator TEXT NOT NULL,
  PRIMARY KEY(event_id,source_id,locator)
);
CREATE TABLE family_link (
  id TEXT PRIMARY KEY NOT NULL,
  parent_pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  child_pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('adoptive','step','foster','guardian')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  note TEXT NOT NULL,
  source_id TEXT REFERENCES genealogy_source(id) ON DELETE SET NULL,
  CHECK(parent_pid <> child_pid)
);
CREATE INDEX family_link_parent ON family_link(parent_pid);
CREATE INDEX family_link_child ON family_link(child_pid);
CREATE TABLE research_note (
  id TEXT PRIMARY KEY NOT NULL,
  pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('question','story')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  conclusion TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('open','resolved')),
  language TEXT NOT NULL,
  narrator TEXT NOT NULL,
  recorder TEXT NOT NULL,
  recorded_on TEXT NOT NULL
);
CREATE INDEX research_by_person ON research_note(pid);
CREATE TABLE research_evidence (
  note_id TEXT NOT NULL REFERENCES research_note(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES genealogy_source(id) ON DELETE CASCADE,
  locator TEXT NOT NULL,
  PRIMARY KEY(note_id,source_id,locator)
);
