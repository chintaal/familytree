-- Version 2: reusable local evidence for specific recorded facts.
CREATE TABLE genealogy_source (
  id TEXT NOT NULL PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  details TEXT NOT NULL,
  attachment_id TEXT REFERENCES attachment(id) ON DELETE SET NULL
);
CREATE INDEX idx_source_attachment ON genealogy_source(attachment_id);

CREATE TABLE citation (
  id TEXT NOT NULL PRIMARY KEY,
  pid TEXT NOT NULL REFERENCES person(pid) ON DELETE CASCADE,
  claim TEXT NOT NULL CHECK (claim IN ('dob', 'place', 'fatherPid', 'motherPid')),
  source_id TEXT NOT NULL REFERENCES genealogy_source(id) ON DELETE CASCADE,
  locator TEXT NOT NULL,
  note TEXT NOT NULL
);
CREATE INDEX idx_citation_person ON citation(pid, claim);
CREATE INDEX idx_citation_source ON citation(source_id);

-- Edits, imports, and parent deletion must not silently reassign evidence.
CREATE TRIGGER unlink_changed_claims
AFTER UPDATE OF dob, place, father_pid, mother_pid ON person
WHEN NEW.dob IS NOT OLD.dob OR NEW.place IS NOT OLD.place
  OR NEW.father_pid IS NOT OLD.father_pid OR NEW.mother_pid IS NOT OLD.mother_pid
BEGIN
  DELETE FROM citation WHERE pid = OLD.pid AND (
    (claim = 'dob' AND NEW.dob IS NOT OLD.dob) OR
    (claim = 'place' AND NEW.place IS NOT OLD.place) OR
    (claim = 'fatherPid' AND NEW.father_pid IS NOT OLD.father_pid) OR
    (claim = 'motherPid' AND NEW.mother_pid IS NOT OLD.mother_pid)
  );
END;
