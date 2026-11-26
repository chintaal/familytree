import { db } from "./db.ts";

/** Includes local writes and commits from other SQLite connections. */
export function databaseRevision(): string {
  return JSON.stringify([
    db().prepare("SELECT total_changes() AS n").get(),
    db().prepare("PRAGMA data_version").get(),
  ]);
}
