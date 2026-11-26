import type { Citation, GenealogySource } from "@ft/shared";
import { db } from "./db.ts";

const SOURCE_COLUMNS = "id, title, details, attachment_id AS attachmentId";
const CITATION_COLUMNS = "id, pid, claim, source_id AS sourceId, locator, note";

export function sources(): GenealogySource[] {
  return db()
    .prepare(`SELECT ${SOURCE_COLUMNS} FROM genealogy_source ORDER BY title COLLATE NOCASE, id`)
    .all() as unknown as GenealogySource[];
}

export function source(id: string): GenealogySource | undefined {
  return db().prepare(`SELECT ${SOURCE_COLUMNS} FROM genealogy_source WHERE id=?`).get(id) as
    GenealogySource | undefined;
}

export function saveSource(item: GenealogySource): void {
  db()
    .prepare(
      `INSERT INTO genealogy_source(id,title,details,attachment_id) VALUES(?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, details=excluded.details,
       attachment_id=excluded.attachment_id`,
    )
    .run(item.id, item.title, item.details, item.attachmentId);
}

export function removeSource(id: string): void {
  db().prepare("DELETE FROM genealogy_source WHERE id=?").run(id);
}

export function citationsOf(pid: string): Citation[] {
  return db()
    .prepare(`SELECT ${CITATION_COLUMNS} FROM citation WHERE pid=? ORDER BY claim, locator, id`)
    .all(pid) as unknown as Citation[];
}

export function hasCitation(pid: string, id: string): boolean {
  return !!db().prepare("SELECT 1 FROM citation WHERE pid=? AND id=?").get(pid, id);
}

export function saveCitation(item: Citation): void {
  db()
    .prepare(
      `INSERT INTO citation(id,pid,claim,source_id,locator,note) VALUES(?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET pid=excluded.pid, claim=excluded.claim,
       source_id=excluded.source_id, locator=excluded.locator, note=excluded.note`,
    )
    .run(item.id, item.pid, item.claim, item.sourceId, item.locator, item.note);
}

export function removeCitation(pid: string, id: string): void {
  db().prepare("DELETE FROM citation WHERE pid=? AND id=?").run(pid, id);
}

export function mergeCitationCandidates(sourcePid: string): Citation[] {
  return db()
    .prepare(
      `SELECT ${CITATION_COLUMNS} FROM citation WHERE pid=? OR
         (claim='fatherPid' AND pid IN (SELECT pid FROM person WHERE father_pid=?)) OR
         (claim='motherPid' AND pid IN (SELECT pid FROM person WHERE mother_pid=?))`,
    )
    .all(sourcePid, sourcePid, sourcePid) as unknown as Citation[];
}
