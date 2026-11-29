import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import { DB_PATH } from "../config.ts";
import type { Person, Gender, Marriage } from "@ft/shared";
import { preserveSharedEvents } from "./life-records.ts";
import { preserveSharedPhotos } from "./photos.ts";
import { migrate } from "./migrations.ts";

let _db: DatabaseSync | null = null;

export function db(): DatabaseSync {
  if (_db) return _db;
  mkdirSync(dirname(DB_PATH), { recursive: true, mode: 0o700 });
  const isNew = DB_PATH !== ":memory:" && !existsSync(DB_PATH);
  const d = new DatabaseSync(DB_PATH);
  try {
    if (isNew) chmodSync(DB_PATH, 0o600);
    migrate(d);
    d.exec("PRAGMA journal_mode = WAL");
  } catch (error) {
    d.close();
    throw error;
  }
  _db = d;
  return d;
}

/** Reset all data (keeps file). Used by importer for a clean reload. */
export function resetData(): void {
  const d = db();
  d.exec(
    "DELETE FROM photo_album; DELETE FROM field_definition; DELETE FROM genealogy_source; DELETE FROM attachment; DELETE FROM media; DELETE FROM marriage; DELETE FROM person; DELETE FROM import_run; DELETE FROM source_template;",
  );
}

// ---------- row mapping ----------

interface PersonRow {
  [column: string]: string | number | null;
  pid: string;
  sort_order: number | null;
  name: string;
  gender: string;
  dob: string | null;
  father_pid: string | null;
  mother_pid: string | null;
  spouse_pid: string | null;
  sibling_number: number | null;
  identity: number | null;
  alive: number | null;
  whose_side: string | null;
  place: string | null;
  comment: string | null;
}

function toBool(v: number | null): boolean | null {
  return v === null || v === undefined ? null : v !== 0;
}

export function rowToPerson(r: PersonRow): Person {
  return {
    pid: r.pid,
    sortOrder: r.sort_order,
    name: r.name,
    gender: r.gender as Gender,
    dob: r.dob,
    fatherPid: r.father_pid,
    motherPid: r.mother_pid,
    spousePid: r.spouse_pid,
    siblingNumber: r.sibling_number,
    identity: toBool(r.identity),
    alive: toBool(r.alive),
    whoseSide: r.whose_side,
    place: r.place,
    comment: r.comment,
  };
}

const PERSON_COLS =
  "pid, sort_order, name, gender, dob, father_pid, mother_pid, spouse_pid, sibling_number, identity, alive, whose_side, place, comment";

// ---------- person access ----------

export function getPerson(pid: string): Person | null {
  const r = db().prepare(`SELECT ${PERSON_COLS} FROM person WHERE pid = ?`).get(pid) as
    PersonRow | undefined;
  return r ? rowToPerson(r) : null;
}

export function allPersons(): Person[] {
  const rows = db()
    .prepare(`SELECT ${PERSON_COLS} FROM person ORDER BY sort_order, pid`)
    .all() as PersonRow[];
  return rows.map(rowToPerson);
}

export function searchPersons(q: string, limit = 50): Person[] {
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = db()
    .prepare(
      `SELECT ${PERSON_COLS} FROM person
       WHERE EXISTS (SELECT 1 FROM person_name n WHERE n.pid=person.pid AND n.name LIKE ? ESCAPE '\\')
       OR name LIKE ? ESCAPE '\\' OR pid LIKE ? ESCAPE '\\' OR place LIKE ? ESCAPE '\\'
       ORDER BY name LIMIT ?`,
    )
    .all(like, like, like, like, limit) as PersonRow[];
  return rows.map(rowToPerson);
}

export function childrenOf(pid: string): Person[] {
  const rows = db()
    .prepare(
      `SELECT ${PERSON_COLS} FROM person
       WHERE father_pid = ? OR mother_pid = ?
       ORDER BY sibling_number, sort_order, pid`,
    )
    .all(pid, pid) as PersonRow[];
  return rows.map(rowToPerson);
}

function fromBool(v: boolean | null | undefined): number | null {
  return v === null || v === undefined ? null : v ? 1 : 0;
}

export function insertPerson(p: Person, rawJson?: string): void {
  db()
    .prepare(
      `INSERT INTO person (pid, sort_order, name, gender, dob, father_pid, mother_pid, spouse_pid,
        sibling_number, identity, alive, whose_side, place, comment, raw_json)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      p.pid,
      p.sortOrder,
      p.name,
      p.gender,
      p.dob,
      p.fatherPid,
      p.motherPid,
      p.spousePid,
      p.siblingNumber,
      fromBool(p.identity),
      fromBool(p.alive),
      p.whoseSide,
      p.place,
      p.comment,
      rawJson ?? null,
    );
}

export function updatePerson(pid: string, p: Partial<Person>): Person | null {
  const existing = getPerson(pid);
  if (!existing) return null;
  const merged: Person = { ...existing, ...p, pid };
  db()
    .prepare(
      `UPDATE person SET sort_order=?, name=?, gender=?, dob=?, father_pid=?, mother_pid=?, spouse_pid=?,
        sibling_number=?, identity=?, alive=?, whose_side=?, place=?, comment=? WHERE pid=?`,
    )
    .run(
      merged.sortOrder,
      merged.name,
      merged.gender,
      merged.dob,
      merged.fatherPid,
      merged.motherPid,
      merged.spousePid,
      merged.siblingNumber,
      fromBool(merged.identity),
      fromBool(merged.alive),
      merged.whoseSide,
      merged.place,
      merged.comment,
      pid,
    );
  return getPerson(pid);
}

export function deletePerson(pid: string): boolean {
  // null out references so we never leave dangling FKs
  const d = db();
  d.prepare("UPDATE person SET father_pid=NULL WHERE father_pid=?").run(pid);
  d.prepare("UPDATE person SET mother_pid=NULL WHERE mother_pid=?").run(pid);
  d.prepare("UPDATE person SET spouse_pid=NULL WHERE spouse_pid=?").run(pid);
  d.prepare("DELETE FROM marriage WHERE partner_a=? OR partner_b=?").run(pid, pid);
  preserveSharedEvents(pid);
  preserveSharedPhotos(pid);
  d.prepare("DELETE FROM attachment WHERE pid=?").run(pid);
  d.prepare("DELETE FROM media WHERE pid=?").run(pid);
  const info = d.prepare("DELETE FROM person WHERE pid=?").run(pid);
  return info.changes > 0;
}

export function nextPid(): string {
  const n =
    allPersons().reduce(
      (max, p) => (/^P\d+$/.test(p.pid) ? Math.max(max, Number(p.pid.slice(1))) : max),
      0,
    ) + 1;
  return "P" + String(n).padStart(4, "0");
}

export function rawJsonOf(pid: string): Record<string, unknown> | null {
  const r = db().prepare("SELECT raw_json FROM person WHERE pid=?").get(pid) as
    { raw_json: string | null } | undefined;
  if (!r || !r.raw_json) return null;
  try {
    return JSON.parse(r.raw_json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// ---------- marriages ----------

export function marriagesOf(pid: string): Marriage[] {
  const rows = db()
    .prepare(
      `SELECT id, partner_a, partner_b, is_primary, m_date, m_place, status
       FROM marriage WHERE partner_a=? OR partner_b=?`,
    )
    .all(pid, pid) as Array<{
    id: number;
    partner_a: string;
    partner_b: string;
    is_primary: number;
    m_date: string | null;
    m_place: string | null;
    status: string | null;
  }>;
  return rows.map((r) => ({
    id: r.id,
    partnerA: r.partner_a,
    partnerB: r.partner_b,
    isPrimary: r.is_primary !== 0,
    date: r.m_date,
    place: r.m_place,
    status: r.status,
  }));
}

export function allMarriages(): Marriage[] {
  const rows = db()
    .prepare(`SELECT id, partner_a, partner_b, is_primary, m_date, m_place, status FROM marriage`)
    .all() as Array<{
    id: number;
    partner_a: string;
    partner_b: string;
    is_primary: number;
    m_date: string | null;
    m_place: string | null;
    status: string | null;
  }>;
  return rows.map((r) => ({
    id: r.id,
    partnerA: r.partner_a,
    partnerB: r.partner_b,
    isPrimary: r.is_primary !== 0,
    date: r.m_date,
    place: r.m_place,
    status: r.status,
  }));
}

export function insertMarriage(a: string, b: string, primary = true): void {
  const [x, y] = a < b ? [a, b] : [b, a]; // canonical order to dedupe via UNIQUE
  db()
    .prepare("INSERT OR IGNORE INTO marriage (partner_a, partner_b, is_primary) VALUES (?,?,?)")
    .run(x, y, primary ? 1 : 0);
}

// ---------- meta + template ----------

export function setMeta(key: string, value: string): void {
  db()
    .prepare(
      "INSERT INTO app_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
    .run(key, value);
}

export function getMeta(key: string): string | null {
  const r = db().prepare("SELECT value FROM app_meta WHERE key=?").get(key) as
    { value: string } | undefined;
  return r ? r.value : null;
}

export function saveTemplate(filename: string, bytes: Uint8Array): void {
  db().prepare("DELETE FROM source_template").run();
  db()
    .prepare("INSERT INTO source_template (filename, bytes, imported_at) VALUES (?,?,?)")
    .run(filename, bytes, new Date().toISOString());
}

export function loadTemplate(): { filename: string; bytes: Uint8Array } | null {
  const r = db()
    .prepare("SELECT filename, bytes FROM source_template ORDER BY id DESC LIMIT 1")
    .get() as { filename: string; bytes: Uint8Array } | undefined;
  return r ?? null;
}

export function recordImport(persons: number, warnings: string[]): void {
  db()
    .prepare("INSERT INTO import_run (at, persons, warnings_json) VALUES (?,?,?)")
    .run(new Date().toISOString(), persons, JSON.stringify(warnings));
}
