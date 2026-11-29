import type { Album, Photo, PhotoDetails, PhotoRect, PhotoTag, Portrait } from "@ft/shared";
import { db } from "./db.ts";

export function albums(): Album[] {
  return db()
    .prepare("SELECT id,title FROM photo_album ORDER BY title COLLATE NOCASE,id")
    .all() as unknown as Album[];
}

export function addAlbum(album: Album) {
  if (db().prepare("SELECT id FROM photo_album WHERE title=? COLLATE NOCASE").get(album.title))
    throw new Error("An album already has this title");
  db().prepare("INSERT INTO photo_album(id,title) VALUES(?,?)").run(album.id, album.title);
}

export function removeAlbum(id: string) {
  if (!db().prepare("DELETE FROM photo_album WHERE id=?").run(id).changes)
    throw new Error("Album not found");
}

export function photos(pid?: string, id?: string): Photo[] {
  const rows = db()
    .prepare(
      `SELECT a.id,a.pid,p.name ownerName,a.filename,a.mime,a.size,a.caption,a.created_at createdAt,
    coalesce(d.title,'') title,coalesce(d.description,'') description,coalesce(d.photographer,'') photographer,
    coalesce(d.taken,'') taken,coalesce(d.scanned,'') scanned,coalesce(d.place,'') place,
    coalesce(d.credit,'') credit,coalesce(d.rights,'') rights FROM attachment a JOIN person p ON p.pid=a.pid
    LEFT JOIN photo_detail d ON d.attachment_id=a.id
    WHERE a.mime LIKE 'image/%' AND (? IS NULL OR a.id=?) AND
      (? IS NULL OR a.pid=? OR EXISTS(SELECT 1 FROM photo_tag t WHERE t.attachment_id=a.id AND t.pid=?))
    ORDER BY a.created_at DESC,a.id`,
    )
    .all(id ?? null, id ?? null, pid ?? null, pid ?? null, pid ?? null);
  const result = new Map<string, Photo>();
  for (const row of rows) {
    const item = {
      ...row,
      tags: [],
      albums: [],
      events: [],
      portraits: [],
      sources: [],
    } as unknown as Photo;
    result.set(item.id, item);
  }
  if (!result.size) return [];
  // Project only links for the selected photos. JSON membership keeps one bound argument even for long galleries.
  const ids = JSON.stringify([...result.keys()]);
  const selected = "IN (SELECT value FROM json_each(?))";
  for (const row of db()
    .prepare(
      `SELECT t.*,coalesce(p.name,t.label) name FROM photo_tag t LEFT JOIN person p ON t.pid=p.pid WHERE t.attachment_id ${selected} ORDER BY name,t.id`,
    )
    .all(ids)) {
    result.get(String(row.attachment_id))!.tags.push({
      id: String(row.id),
      pid: row.pid as string | null,
      name: String(row.name),
      status: row.status as PhotoTag["status"],
      rect: row.rect ? JSON.parse(String(row.rect)) : null,
    });
  }
  for (const row of db()
    .prepare(
      `SELECT i.attachment_id,a.id,a.title FROM photo_album_item i JOIN photo_album a ON a.id=i.album_id WHERE i.attachment_id ${selected} ORDER BY a.title,a.id`,
    )
    .all(ids))
    result
      .get(String(row.attachment_id))!
      .albums.push({ id: String(row.id), title: String(row.title) });
  for (const row of db()
    .prepare(
      `SELECT i.attachment_id,e.id,e.title,e.kind FROM photo_event i JOIN life_event e ON e.id=i.event_id WHERE i.attachment_id ${selected} ORDER BY e.title,e.id`,
    )
    .all(ids))
    result
      .get(String(row.attachment_id))!
      .events.push({ id: String(row.id), title: String(row.title || row.kind) });
  for (const row of db()
    .prepare(
      `SELECT pid,attachment_id FROM person_portrait WHERE attachment_id ${selected} ORDER BY pid`,
    )
    .all(ids))
    result.get(String(row.attachment_id))!.portraits.push(String(row.pid));
  for (const row of db()
    .prepare(
      `SELECT title,attachment_id FROM genealogy_source WHERE attachment_id ${selected} ORDER BY title`,
    )
    .all(ids))
    result.get(String(row.attachment_id))!.sources.push(String(row.title));
  return [...result.values()];
}

export function savePhotoDetails(id: string, d: PhotoDetails) {
  db()
    .prepare(
      `INSERT INTO photo_detail(attachment_id,title,description,photographer,taken,scanned,place,credit,rights)
    VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(attachment_id) DO UPDATE SET title=excluded.title,
    description=excluded.description, photographer=excluded.photographer,taken=excluded.taken,scanned=excluded.scanned,
    place=excluded.place,credit=excluded.credit,rights=excluded.rights`,
    )
    .run(
      id,
      d.title,
      d.description,
      d.photographer,
      d.taken,
      d.scanned,
      d.place,
      d.credit,
      d.rights,
    );
}

export function addTag(photo: string, tag: PhotoTag) {
  if (
    tag.pid &&
    db().prepare("SELECT id FROM photo_tag WHERE attachment_id=? AND pid=?").get(photo, tag.pid)
  )
    throw new Error("This person already has a tag on this photo");
  db()
    .prepare("INSERT INTO photo_tag(id,attachment_id,pid,label,status,rect) VALUES(?,?,?,?,?,?)")
    .run(tag.id, photo, tag.pid, tag.name, tag.status, tag.rect ? JSON.stringify(tag.rect) : null);
}
export function removeTag(photo: string, id: string) {
  const tag = db()
    .prepare("SELECT pid FROM photo_tag WHERE id=? AND attachment_id=?")
    .get(id, photo);
  if (!tag) throw new Error("Photo tag not found");
  db().prepare("DELETE FROM photo_tag WHERE id=?").run(id);
  if (tag.pid)
    db()
      .prepare(
        "DELETE FROM person_portrait WHERE pid=? AND attachment_id=? AND pid<>(SELECT pid FROM attachment WHERE id=?)",
      )
      .run(tag.pid, photo, photo);
}
export function linkPhoto(photo: string, kind: "album" | "event", id: string, add: boolean) {
  const table = kind === "album" ? "photo_album_item" : "photo_event";
  const column = kind === "album" ? "album_id" : "event_id";
  const parent = kind === "album" ? "photo_album" : "life_event";
  if (!db().prepare(`SELECT id FROM ${parent} WHERE id=?`).get(id))
    throw new Error("Linked record not found");
  if (add)
    db()
      .prepare(`INSERT OR IGNORE INTO ${table}(attachment_id,${column}) VALUES(?,?)`)
      .run(photo, id);
  else db().prepare(`DELETE FROM ${table} WHERE attachment_id=? AND ${column}=?`).run(photo, id);
}

export function chartPortraits(): { pid: string; portrait: Portrait }[] {
  return db()
    .prepare("SELECT pid,attachment_id,crop FROM person_portrait ORDER BY pid")
    .all()
    .map((row) => ({
      pid: String(row.pid),
      portrait: {
        attachmentId: String(row.attachment_id),
        crop: row.crop ? JSON.parse(String(row.crop)) : null,
      },
    }));
}

export function getPortrait(pid: string): Portrait | null {
  const row = db().prepare("SELECT attachment_id,crop FROM person_portrait WHERE pid=?").get(pid);
  return row
    ? {
        attachmentId: String(row.attachment_id),
        crop: row.crop ? JSON.parse(String(row.crop)) : null,
      }
    : null;
}
export function savePortrait(pid: string, attachment: string | null, crop: PhotoRect | null) {
  if (attachment === null) {
    db().prepare("DELETE FROM person_portrait WHERE pid=?").run(pid);
    return;
  }
  const row = db()
    .prepare(
      `SELECT id FROM attachment WHERE id=? AND mime LIKE 'image/%'
    AND (pid=? OR EXISTS(SELECT 1 FROM photo_tag WHERE attachment_id=? AND pid=? AND status='identified'))`,
    )
    .get(attachment, pid, attachment, pid);
  if (!row) throw new Error("Choose a photo attached to this person or one that identifies them");
  db()
    .prepare(
      `INSERT INTO person_portrait(pid,attachment_id,crop) VALUES(?,?,?)
    ON CONFLICT(pid) DO UPDATE SET attachment_id=excluded.attachment_id,crop=excluded.crop`,
    )
    .run(pid, attachment, crop ? JSON.stringify(crop) : null);
}

export function portraitConflict(source: string, target: string) {
  const a = getPortrait(target),
    b = getPortrait(source);
  if (!a || !b || JSON.stringify(a) === JSON.stringify(b)) return [];
  const label = (p: Portrait) => {
    const name = db()
      .prepare("SELECT filename FROM attachment WHERE id=?")
      .get(p.attachmentId)?.filename;
    return p.crop ? `${name} (framed)` : String(name);
  };
  return [{ field: "portrait", target: label(a), source: label(b) }];
}

export function mergePhotoReferences(source: string, target: string, preferSource: boolean) {
  const sourcePortrait = getPortrait(source);
  if (sourcePortrait && (preferSource || !getPortrait(target))) {
    db().prepare("DELETE FROM person_portrait WHERE pid=?").run(target);
    db().prepare("UPDATE person_portrait SET pid=? WHERE pid=?").run(target, source);
  }
  db().prepare("DELETE FROM person_portrait WHERE pid=?").run(source);
  // If both people appeared in one photo, retain a confirmed identification and the kept person's rectangle.
  db()
    .prepare(
      `UPDATE photo_tag AS t SET status='identified' WHERE pid=? AND EXISTS
    (SELECT 1 FROM photo_tag s WHERE s.pid=? AND s.attachment_id=t.attachment_id AND s.status='identified')`,
    )
    .run(target, source);
  db()
    .prepare(
      `DELETE FROM photo_tag WHERE pid=? AND attachment_id IN (SELECT attachment_id FROM photo_tag WHERE pid=?)`,
    )
    .run(source, target);
  db().prepare("UPDATE photo_tag SET pid=? WHERE pid=?").run(target, source);
}

export function preserveSharedPhotos(pid: string) {
  db()
    .prepare(
      `UPDATE attachment AS a SET pid=(SELECT min(t.pid) FROM photo_tag t WHERE t.attachment_id=a.id AND t.pid<>? AND t.status='identified')
    WHERE a.pid=? AND EXISTS(SELECT 1 FROM photo_tag t WHERE t.attachment_id=a.id AND t.pid<>? AND t.status='identified')`,
    )
    .run(pid, pid, pid);
}

export function photoHash(id: string) {
  const row = db()
    .prepare("SELECT hash FROM attachment WHERE id=? AND mime LIKE 'image/%'")
    .get(id);
  return row ? String(row.hash) : null;
}

export function photoBytes(hash: string) {
  const row = db().prepare("SELECT bytes FROM file_blob WHERE hash=?").get(hash);
  return row?.bytes as Uint8Array | undefined;
}
