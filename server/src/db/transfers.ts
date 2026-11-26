import type { Marriage, Person } from "@ft/shared";
import {
  db,
  resetData,
  insertPerson,
  saveTemplate,
  setMeta,
  recordImport,
  updatePerson,
} from "./db.ts";

interface ImportedFamily {
  people: Person[];
  marriages: Omit<Marriage, "id">[];
  template?: Uint8Array;
  raw?: Map<string, string>;
  report: { warnings: string[] };
}
/** Called inside the import history transaction, so any write failure restores every table. */
export function storeImportedFamily(data: ImportedFamily, filename: string): void {
  db().exec("PRAGMA defer_foreign_keys=ON");
  resetData();
  db().exec("DELETE FROM place_location");
  if (data.template) saveTemplate(filename, data.template);
  for (const p of data.people)
    insertPerson({ ...p, fatherPid: null, motherPid: null, spousePid: null }, data.raw?.get(p.pid));
  const update = db().prepare(
    "UPDATE person SET father_pid=?,mother_pid=?,spouse_pid=? WHERE pid=?",
  );
  for (const p of data.people) update.run(p.fatherPid, p.motherPid, p.spousePid, p.pid);
  const insert = db().prepare(
    "INSERT INTO marriage(partner_a,partner_b,is_primary,m_date,m_place,status) VALUES(?,?,?,?,?,?)",
  );
  for (const m of data.marriages)
    insert.run(m.partnerA, m.partnerB, m.isPrimary ? 1 : 0, m.date, m.place, m.status);
  setMeta("source_filename", filename);
  setMeta("imported_at", new Date().toISOString());
  recordImport(data.people.length, data.report.warnings);
  if (db().prepare("PRAGMA foreign_key_check").all().length)
    throw new Error("Import contains invalid family references");
}
export function latestHistoryEntry(): { id: number; summary: string } | null {
  const row = db().prepare("SELECT id,summary FROM change_history ORDER BY id DESC LIMIT 1").get();
  return row ? { id: Number(row.id), summary: String(row.summary) } : null;
}

/** Called inside change(); update in place so template/raw rows and attachments are preserved. */
export function storeImportedUpdates(added: Person[], changed: Person[], warnings: string[]): void {
  for (const person of added) insertPerson({ ...person, fatherPid: null, motherPid: null });
  for (const person of added) {
    if (person.fatherPid || person.motherPid) updatePerson(person.pid, person);
  }
  for (const person of changed) updatePerson(person.pid, person);
  recordImport(added.length + changed.length, warnings);
}
