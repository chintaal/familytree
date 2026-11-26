import type { Attachment, Marriage, Person, PlaceGroup } from "@ft/shared";
import { allMarriages, allPersons, db, getPerson, insertMarriage, updatePerson } from "./db.ts";

const ATTACHMENT_COLS = "id,pid,filename,mime,size,caption,created_at AS createdAt";
export function listAttachments(pid: string): Attachment[] {
  return db()
    .prepare(`SELECT ${ATTACHMENT_COLS} FROM attachment WHERE pid=? ORDER BY created_at DESC`)
    .all(pid) as unknown as Attachment[];
}
export function getAttachment(id: string): Attachment | null {
  return (
    (db().prepare(`SELECT ${ATTACHMENT_COLS} FROM attachment WHERE id=?`).get(id) as unknown as
      Attachment | undefined) ?? null
  );
}
export function attachmentFile(id: string) {
  return db()
    .prepare("SELECT filename,mime,bytes FROM attachment JOIN file_blob USING(hash) WHERE id=?")
    .get(id) as { filename: string; mime: string; bytes: Uint8Array } | undefined;
}
export function insertAttachment(item: Attachment, hash: string, bytes: Uint8Array) {
  db().prepare("INSERT OR IGNORE INTO file_blob(hash,bytes) VALUES(?,?)").run(hash, bytes);
  db()
    .prepare(
      "INSERT INTO attachment(id,pid,filename,mime,size,caption,hash,created_at) VALUES(?,?,?,?,?,?,?,?)",
    )
    .run(
      item.id,
      item.pid,
      item.filename,
      item.mime,
      item.size,
      item.caption,
      hash,
      item.createdAt,
    );
}
export function updateCaption(id: string, caption: string) {
  db().prepare("UPDATE attachment SET caption=? WHERE id=?").run(caption, id);
}
export function removeAttachment(id: string) {
  db().prepare("DELETE FROM attachment WHERE id=?").run(id);
}
export function movePersonFiles(source: string, target: string) {
  db().prepare("UPDATE attachment SET pid=? WHERE pid=?").run(target, source);
  db().prepare("UPDATE media SET pid=? WHERE pid=?").run(target, source);
}
export function listPlaces(): PlaceGroup[] {
  const groups = new Map<string, string[]>();
  for (const p of allPersons())
    if (p.place) {
      if (!groups.has(p.place)) groups.set(p.place, []);
      groups.get(p.place)!.push(p.pid);
    }
  const rows = db().prepare("SELECT * FROM place_location").all() as {
    place: string;
    latitude: number;
    longitude: number;
  }[];
  const locations = new Map(rows.map((p) => [p.place, p]));
  return [...groups]
    .map(([place, pids]) => ({
      place,
      pids,
      latitude: locations.get(place)?.latitude ?? null,
      longitude: locations.get(place)?.longitude ?? null,
    }))
    .sort((a, b) => b.pids.length - a.pids.length || a.place.localeCompare(b.place));
}
export function locatePlace(place: string, latitude: number, longitude: number) {
  db()
    .prepare(
      "INSERT INTO place_location(place,latitude,longitude) VALUES(?,?,?) ON CONFLICT(place) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude",
    )
    .run(place, latitude, longitude);
}
export function unlocatePlace(place: string) {
  db().prepare("DELETE FROM place_location WHERE place=?").run(place);
}
function markPrimary(a: string, b: string, primary: boolean) {
  const [x, y] = [a, b].sort();
  db()
    .prepare("UPDATE marriage SET is_primary=? WHERE partner_a=? AND partner_b=?")
    .run(primary ? 1 : 0, x, y);
}
export function clearPrimary(pid: string, other: string) {
  markPrimary(pid, other, false);
  if (getPerson(pid)?.spousePid === other) updatePerson(pid, { spousePid: null });
  if (getPerson(other)?.spousePid === pid) updatePerson(other, { spousePid: null });
}
/** Preserve older relationships while selecting one preferred partner for each person. */
export function selectPrimary(a: string, b: string) {
  for (const [pid, next] of [
    [a, b],
    [b, a],
  ]) {
    const previous = getPerson(pid)?.spousePid;
    if (previous && previous !== next) clearPrimary(pid, previous);
    db().prepare("UPDATE marriage SET is_primary=0 WHERE partner_a=? OR partner_b=?").run(pid, pid);
  }
  updatePerson(a, { spousePid: b });
  updatePerson(b, { spousePid: a });
  insertMarriage(a, b, true);
  markPrimary(a, b, true);
}
export function saveMarriage(m: Omit<Marriage, "id">): Marriage {
  const [a, b] = [m.partnerA, m.partnerB].sort();
  insertMarriage(a, b, m.isPrimary);
  if (m.isPrimary) selectPrimary(a, b);
  else clearPrimary(a, b);
  db()
    .prepare(
      "UPDATE marriage SET is_primary=?,m_date=?,m_place=?,status=? WHERE partner_a=? AND partner_b=?",
    )
    .run(m.isPrimary ? 1 : 0, m.date, m.place, m.status, a, b);
  return allMarriages().find((row) => row.partnerA === a && row.partnerB === b)!;
}
export function removeMarriage(m: Marriage) {
  clearPrimary(m.partnerA, m.partnerB);
  db().prepare("DELETE FROM marriage WHERE id=?").run(m.id);
}
/** Keep unrelated IDs and use the kept person's metadata when two links collide. */
export function moveMarriages(source: string, target: string) {
  const related = allMarriages().filter((m) => m.partnerA === source || m.partnerB === source);
  for (const m of related) {
    db().prepare("DELETE FROM marriage WHERE id=?").run(m.id);
    const a = m.partnerA === source ? target : m.partnerA,
      b = m.partnerB === source ? target : m.partnerB;
    if (a === b) continue;
    const [x, y] = [a, b].sort();
    insertMarriage(x, y, m.isPrimary);
    db()
      .prepare(
        "UPDATE marriage SET m_date=COALESCE(m_date,?),m_place=COALESCE(m_place,?),status=COALESCE(status,?) WHERE partner_a=? AND partner_b=?",
      )
      .run(m.date, m.place, m.status, x, y);
  }
}
export function storeMergedPeople(people: Person[], source: string, target: string) {
  for (const p of people) updatePerson(p.pid, p);
  movePersonFiles(source, target);
  moveMarriages(source, target);
}
