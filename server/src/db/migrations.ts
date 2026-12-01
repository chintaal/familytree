import { readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";

const MIGRATIONS = ["schema.sql", "citations.sql", "records.sql", "media-library.sql"];
export const RECORD_TABLES = [
  "field_definition",
  "field_option",
  "person_field_value",
  "person_name",
  "life_event",
  "event_participant",
  "event_evidence",
  "family_link",
  "research_note",
  "research_evidence",
] as const;

export const PHOTO_TABLES = [
  "photo_detail",
  "photo_album",
  "photo_album_item",
  "photo_tag",
  "photo_event",
  "person_portrait",
] as const;

export const SCHEMA_VERSION = MIGRATIONS.length;

function schemaVersion(d: DatabaseSync): number {
  const version = Number(d.prepare("PRAGMA user_version").get()?.user_version);
  if (version > SCHEMA_VERSION)
    throw new Error("This database was created by a newer Family Tree version");
  if (version < 0) throw new Error("Invalid Family Tree schema version");
  return version;
}

/** Advance all pending migrations atomically, including their version markers. */
export function migrate(d: DatabaseSync): void {
  d.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON");
  if (schemaVersion(d) === SCHEMA_VERSION) return;
  d.exec("BEGIN IMMEDIATE");
  try {
    // Another connection may have migrated while we waited for the write lock.
    for (let version = schemaVersion(d); version < SCHEMA_VERSION; version++) {
      d.exec(readFileSync(new URL(MIGRATIONS[version], import.meta.url), "utf8"));
      d.exec(`PRAGMA user_version = ${version + 1}`);
    }
    d.exec("COMMIT");
  } catch (error) {
    d.exec("ROLLBACK");
    throw error;
  }
}

/** Check backup shape before migration (never bootstrap a random SQLite file). */
export function validateBackup(d: DatabaseSync): void {
  const version = schemaVersion(d);
  if (d.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok")
    throw new Error("Backup failed integrity check");
  const required = ["person", "marriage", "media", "app_meta", "source_template", "import_run"];
  if (version >= 1) required.push("attachment", "file_blob", "place_location", "change_history");
  if (version >= 2) required.push("genealogy_source", "citation");
  if (version >= 3) required.push(...RECORD_TABLES);
  if (version >= 4) required.push(...PHOTO_TABLES);
  const table = d.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?");
  for (const name of required) if (!table.get(name)) throw new Error(`Backup is missing ${name}`);
  if (d.prepare("PRAGMA foreign_key_check").get())
    throw new Error("Backup contains broken references");
}
