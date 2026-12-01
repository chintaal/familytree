import type { FamilyLink, LifeEvent, PersonName, ResearchNote, SourceReference } from "@ft/shared";
import { db } from "./db.ts";

export function personNames(pid: string): PersonName[] {
  return db()
    .prepare(
      `SELECT id,pid,name,kind,language,script,used_from AS usedFrom,used_until AS usedUntil
    FROM person_name WHERE pid=? ORDER BY name COLLATE NOCASE,id`,
    )
    .all(pid) as unknown as PersonName[];
}
export function saveName(n: PersonName) {
  db()
    .prepare(
      `INSERT INTO person_name VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,language=excluded.language,script=excluded.script,
    used_from=excluded.used_from,used_until=excluded.used_until`,
    )
    .run(n.id, n.pid, n.name, n.kind, n.language, n.script, n.usedFrom, n.usedUntil);
}
type EvidenceTable = "event_evidence" | "research_evidence";
function saveReferences(
  table: EvidenceTable,
  key: "event_id" | "note_id",
  id: string,
  items: SourceReference[],
) {
  db().prepare(`DELETE FROM ${table} WHERE ${key}=?`).run(id);
  const add = db().prepare(`INSERT INTO ${table}(${key},source_id,locator) VALUES(?,?,?)`);
  for (const ref of items) add.run(id, ref.sourceId, ref.locator);
}
function grouped<T extends { owner: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const entries = map.get(row.owner) ?? [];
    entries.push(row);
    map.set(row.owner, entries);
  }
  return map;
}
export function lifeEvents(pid?: string): LifeEvent[] {
  const where =
    pid === undefined
      ? ""
      : "WHERE e.pid=? OR e.id IN (SELECT event_id FROM event_participant WHERE pid=?)";
  const args = pid === undefined ? [] : [pid, pid];
  const rows = db()
    .prepare(
      `SELECT id,pid,kind,title,date,end_date AS endDate,place,description,preferred,preference_reason AS preferenceReason FROM life_event e ${where} ORDER BY title COLLATE NOCASE,id`,
    )
    .all(...args) as unknown as (Omit<LifeEvent, "preferred" | "participants" | "evidence"> & {
    preferred: number;
  })[];
  const filter =
    pid === undefined ? "" : `WHERE event_id IN (SELECT id FROM life_event e ${where})`;
  const participants = grouped(
    db()
      .prepare(`SELECT event_id AS owner,pid,role FROM event_participant ${filter} ORDER BY pid`)
      .all(...args) as unknown as { owner: string; pid: string; role: string }[],
  );
  const evidence = grouped(
    db()
      .prepare(
        `SELECT event_id AS owner,source_id AS sourceId,locator FROM event_evidence ${filter} ORDER BY source_id,locator`,
      )
      .all(...args) as unknown as ({ owner: string } & SourceReference)[],
  );
  return rows.map((row) => ({
    ...row,
    preferred: Boolean(row.preferred),
    participants: (participants.get(row.id) ?? []).map(({ pid, role }) => ({ pid, role })),
    evidence: (evidence.get(row.id) ?? []).map(({ sourceId, locator }) => ({ sourceId, locator })),
  }));
}
export function saveEvent(e: LifeEvent) {
  if (e.preferred)
    db()
      .prepare("UPDATE life_event SET preferred=0 WHERE pid=? AND kind=? AND preferred=1 AND id<>?")
      .run(e.pid, e.kind, e.id);
  db()
    .prepare(
      `INSERT INTO life_event VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    kind=excluded.kind,title=excluded.title,date=excluded.date,end_date=excluded.end_date,place=excluded.place,description=excluded.description,
    preference_reason=excluded.preference_reason,preferred=excluded.preferred`,
    )
    .run(
      e.id,
      e.pid,
      e.kind,
      e.title,
      e.date,
      e.endDate,
      e.place,
      e.description,
      e.preferenceReason,
      Number(e.preferred),
    );
  db().prepare("DELETE FROM event_participant WHERE event_id=?").run(e.id);
  const add = db().prepare("INSERT INTO event_participant(event_id,pid,role) VALUES(?,?,?)");
  for (const p of e.participants) add.run(e.id, p.pid, p.role);
  saveReferences("event_evidence", "event_id", e.id, e.evidence);
}
export function familyLinks(pid: string): FamilyLink[] {
  return db()
    .prepare(
      `SELECT f.id,parent_pid AS parentPid,p.name AS parentName,child_pid AS childPid,c.name AS childName,
    kind,start_date AS startDate,end_date AS endDate,note,source_id AS sourceId FROM family_link f JOIN person p ON p.pid=f.parent_pid
    JOIN person c ON c.pid=f.child_pid WHERE parent_pid=? OR child_pid=? ORDER BY kind,parentName,childName,f.id`,
    )
    .all(pid, pid) as unknown as FamilyLink[];
}
export function saveFamilyLink(link: Omit<FamilyLink, "childName" | "parentName">) {
  db()
    .prepare(
      `INSERT INTO family_link VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET parent_pid=excluded.parent_pid,
    child_pid=excluded.child_pid,kind=excluded.kind,start_date=excluded.start_date,end_date=excluded.end_date,
    note=excluded.note,source_id=excluded.source_id`,
    )
    .run(
      link.id,
      link.parentPid,
      link.childPid,
      link.kind,
      link.startDate,
      link.endDate,
      link.note,
      link.sourceId,
    );
}
export function researchNotes(pid: string): ResearchNote[] {
  const rows = db()
    .prepare(
      `SELECT id,pid,kind,title,body,conclusion,status,language,narrator,recorder,recorded_on AS recordedOn
      FROM research_note WHERE pid=? ORDER BY status,title,id`,
    )
    .all(pid) as unknown as ResearchNote[];
  const refs = grouped(
    db()
      .prepare(
        `SELECT note_id AS owner,source_id AS sourceId,locator FROM research_evidence WHERE note_id IN
    (SELECT id FROM research_note WHERE pid=?) ORDER BY source_id,locator`,
      )
      .all(pid) as unknown as ({ owner: string } & SourceReference)[],
  );
  return rows.map((r) => ({
    ...r,
    evidence: (refs.get(r.id) ?? []).map(({ sourceId, locator }) => ({ sourceId, locator })),
  }));
}
export function saveResearch(n: ResearchNote) {
  db()
    .prepare(
      `INSERT INTO research_note VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    kind=excluded.kind,title=excluded.title,body=excluded.body,conclusion=excluded.conclusion,status=excluded.status,language=excluded.language,
    narrator=excluded.narrator,recorder=excluded.recorder,recorded_on=excluded.recorded_on`,
    )
    .run(
      n.id,
      n.pid,
      n.kind,
      n.title,
      n.body,
      n.conclusion,
      n.status,
      n.language,
      n.narrator,
      n.recorder,
      n.recordedOn,
    );
  saveReferences("research_evidence", "note_id", n.id, n.evidence);
}
export type RecordTable = "person_name" | "life_event" | "family_link" | "research_note";
export function ownsRecord(table: RecordTable, pid: string, id: string): boolean {
  return Boolean(
    table === "family_link"
      ? db()
          .prepare("SELECT 1 FROM family_link WHERE id=? AND (parent_pid=? OR child_pid=?)")
          .get(id, pid, pid)
      : db().prepare(`SELECT 1 FROM ${table} WHERE pid=? AND id=?`).get(pid, id),
  );
}
export function deleteRecord(table: RecordTable, id: string) {
  db().prepare(`DELETE FROM ${table} WHERE id=?`).run(id);
}
export function preserveSharedEvents(pid: string) {
  const shared = db()
    .prepare(
      "SELECT e.id,MIN(p.pid) AS next FROM life_event e JOIN event_participant p ON e.id=p.event_id WHERE e.pid=? GROUP BY e.id",
    )
    .all(pid) as unknown as { id: string; next: string }[];
  for (const event of shared) {
    db().prepare("UPDATE life_event SET preferred=0,pid=? WHERE id=?").run(event.next, event.id);
    db()
      .prepare("DELETE FROM event_participant WHERE pid=? AND event_id=?")
      .run(event.next, event.id);
  }
}
export function moveLifeRecords(source: string, target: string) {
  const d = db();
  d.prepare("UPDATE person_name SET pid=? WHERE pid=?").run(target, source);
  d.prepare("UPDATE research_note SET pid=? WHERE pid=?").run(target, source);
  // Keep both accounts, and retain the surviving person's preference if both had one.
  d.prepare(
    "UPDATE life_event SET preferred=0 WHERE pid=? AND kind IN (SELECT kind FROM life_event WHERE pid=? AND preferred=1)",
  ).run(source, target);
  d.prepare("UPDATE life_event SET pid=? WHERE pid=?").run(target, source);
  d.prepare(
    `INSERT OR IGNORE INTO event_participant(event_id,pid,role) SELECT event_id,?,role
    FROM event_participant WHERE pid=? AND event_id NOT IN (SELECT id FROM life_event WHERE pid=?)`,
  ).run(target, source, target);
  d.prepare(
    "DELETE FROM event_participant WHERE pid=? OR (pid=? AND event_id IN (SELECT id FROM life_event WHERE pid=?))",
  ).run(source, target, target);
  d.prepare("UPDATE family_link SET parent_pid=? WHERE parent_pid=?").run(target, source);
  d.prepare("UPDATE family_link SET child_pid=? WHERE child_pid=?").run(target, source);
}

export function usesOfSource(sourceId: string) {
  return db()
    .prepare(
      `SELECT refs.recordId,refs.pid,p.name,refs.label,refs.locator,refs.section FROM (
    SELECT id AS recordId,pid,CASE claim WHEN 'dob' THEN 'Birth date' WHEN 'place' THEN 'Place' WHEN 'fatherPid' THEN 'Father link' ELSE 'Mother link' END AS label,locator,'evidence' AS section
      FROM citation WHERE source_id=?
    UNION ALL SELECT e.id,e.pid,e.title,r.locator,'life' FROM event_evidence r JOIN life_event e ON e.id=r.event_id WHERE r.source_id=?
    UNION ALL SELECT n.id,n.pid,n.title,r.locator,'evidence' FROM research_evidence r JOIN research_note n ON n.id=r.note_id WHERE r.source_id=?
    UNION ALL SELECT id,child_pid,kind||' relationship','','family' FROM family_link WHERE source_id=?
  ) refs JOIN person p ON p.pid=refs.pid ORDER BY p.name,refs.label,refs.locator`,
    )
    .all(sourceId, sourceId, sourceId, sourceId);
}
