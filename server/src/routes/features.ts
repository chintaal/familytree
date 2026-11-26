import { Hono } from "hono";
import { z } from "zod";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { allPersons, allMarriages, getPerson } from "../db/db.ts";
import {
  listAttachments,
  getAttachment,
  attachmentFile,
  insertAttachment,
  updateCaption,
  removeAttachment,
  listPlaces,
  locatePlace,
  unlocatePlace,
  saveMarriage,
  removeMarriage,
} from "../db/features.ts";
import { createBackup, listBackups, readBackup } from "../db/backups.ts";
import { databaseRevision } from "../db/revision.ts";
import { MAX_ATTACHMENT_BYTES } from "../config.ts";
import { change, history, restoreBefore } from "../services/history.ts";
import { mergePeople, mergePlan } from "../services/merge.ts";
import { invalidateIndex } from "../services/genealogy.ts";
import { invalidateDerived } from "../services/derived.ts";
import { parseDate } from "../services/dates.ts";

export const features = new Hono();
const invalidate = () => {
  invalidateIndex();
  invalidateDerived();
};
function write<T>(summary: string, fn: () => T): T {
  const result = change(summary, fn);
  invalidate();
  return result;
}
const json = async (c: { req: { json: () => Promise<unknown> } }) => c.req.json().catch(() => null);

features.get("/history", (c) => c.json(history()));
features.post("/history/:id/restore", async (c) => {
  const body = z.object({ confirm: z.literal(true) }).parse(await json(c));
  if (body.confirm) restoreBefore(z.coerce.number().int().positive().parse(c.req.param("id")));
  invalidate();
  return c.json({ restored: true });
});
const mergeSecret = randomBytes(32);
function mergeToken(target: string, source: string) {
  return createHmac("sha256", mergeSecret)
    .update(JSON.stringify([target, source, databaseRevision()]))
    .digest("hex");
}
const mergeInput = z.object({
  targetPid: z.string(),
  sourcePid: z.string(),
  choices: z.record(z.string(), z.enum(["target", "source"])).default({}),
});
features.post("/merge/preview", async (c) => {
  const body = mergeInput.parse(await json(c));
  const full = mergePlan(body.targetPid, body.sourcePid, body.choices);
  const { target, source, merged, conflicts, references } = full;
  const plan = {
    target,
    source,
    merged,
    conflicts,
    references,
    token: mergeToken(body.targetPid, body.sourcePid),
  };
  return c.json(plan);
});
features.post("/merge", async (c) => {
  const body = mergeInput
    .extend({ confirm: z.literal(true), token: z.string() })
    .parse(await json(c));
  if (body.token !== mergeToken(body.targetPid, body.sourcePid))
    return c.json(
      { error: "The family has changed. Preview this merge again before confirming." },
      409,
    );
  const result = write(`Merge ${body.sourcePid} into ${body.targetPid}`, () =>
    mergePeople(body.targetPid, body.sourcePid, body.choices),
  );
  return c.json(result);
});

const marriageInput = z.object({
  partnerA: z.string(),
  partnerB: z.string(),
  isPrimary: z.boolean().default(false),
  date: z.string().trim().max(100).nullable().default(null),
  place: z.string().trim().max(500).nullable().default(null),
  status: z
    .enum(["married", "divorced", "separated", "widowed", "unknown"])
    .nullable()
    .default(null),
});
features.post("/marriages", async (c) => {
  const b = marriageInput.parse(await json(c));
  if (b.partnerA === b.partnerB || !getPerson(b.partnerA) || !getPerson(b.partnerB))
    return c.json({ error: "Choose two different existing people" }, 400);
  const [a, d] = [b.partnerA, b.partnerB].sort();
  const saved = write(`Save marriage ${a} / ${d}`, () => saveMarriage(b));
  return c.json(saved);
});
features.delete("/marriages/:id", (c) => {
  const id = z.coerce.number().int().positive().parse(c.req.param("id"));
  const m = allMarriages().find((m) => m.id === id);
  if (!m) return c.json({ error: "Marriage not found" }, 404);
  write(`Remove marriage ${m.partnerA} / ${m.partnerB}`, () => removeMarriage(m));
  return c.json({ deleted: true });
});

features.get("/persons/:pid/attachments", (c) => {
  const pid = c.req.param("pid");
  return getPerson(pid) ? c.json(listAttachments(pid)) : c.json({ error: "Person not found" }, 404);
});
features.post("/persons/:pid/attachments", async (c) => {
  const pid = c.req.param("pid");
  if (!getPerson(pid)) return c.json({ error: "Person not found" }, 404);
  const form = await c.req.parseBody();
  const file = form.file;
  if (!(file instanceof File)) return c.json({ error: "Choose a file" }, 400);
  if (file.size > MAX_ATTACHMENT_BYTES || !file.size)
    return c.json({ error: "File must be between 1 byte and 10 MB" }, 400);
  const bytes = Buffer.from(await file.arrayBuffer());
  const ext = file.name.split(".").pop()?.toLowerCase();
  let mime = "";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    mime = "image/png";
  else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) mime = "image/jpeg";
  else if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
    mime = "image/webp";
  else if (bytes.toString("ascii", 0, 5) === "%PDF-") mime = "application/pdf";
  else if (ext === "txt" && !bytes.includes(0)) {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    mime = "text/plain";
  } else if (ext === "docx" && bytes[0] === 80 && bytes[1] === 75)
    mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (!mime) return c.json({ error: "Use PNG, JPEG, WebP, PDF, UTF-8 text or DOCX" }, 400);
  const id = randomUUID(),
    hash = createHash("sha256").update(bytes).digest("hex");
  const caption = z
    .string()
    .max(2000)
    .parse(form.caption ?? "");
  // eslint-disable-next-line no-control-regex -- Remove control bytes from downloadable filenames.
  const filename = file.name.replace(/[\\/\x00-\x1f]/g, "_").slice(0, 200) || "attachment";
  const item = {
    id,
    pid,
    filename,
    mime,
    size: bytes.length,
    caption,
    createdAt: new Date().toISOString(),
  };
  write(`Attach ${filename} to ${pid}`, () => insertAttachment(item, hash, bytes));
  return c.json(item, 201);
});
features.get("/attachments/:id/file", (c) => {
  const row = attachmentFile(c.req.param("id"));
  if (!row) return c.json({ error: "Attachment not found" }, 404);
  c.header("Content-Type", row.mime);
  const inline = c.req.query("inline") === "1" && row.mime.startsWith("image/");
  c.header(
    "Content-Disposition",
    `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
  );
  c.header("Cache-Control", "no-store");
  return c.body(new Uint8Array(row.bytes));
});
features.patch("/attachments/:id", async (c) => {
  const b = z.object({ caption: z.string().max(2000) }).parse(await json(c));
  const id = c.req.param("id");
  if (!getAttachment(id)) return c.json({ error: "Attachment not found" }, 404);
  write("Edit attachment caption", () => updateCaption(id, b.caption));
  return c.json({ updated: true });
});
features.delete("/attachments/:id", (c) => {
  const id = c.req.param("id");
  if (!getAttachment(id)) return c.json({ error: "Attachment not found" }, 404);
  write("Remove attachment", () => removeAttachment(id));
  return c.json({ deleted: true });
});

features.get("/places", (c) => c.json(listPlaces()));
features.put("/places", async (c) => {
  const b = z
    .object({
      place: z.string().trim().min(1).max(500),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .parse(await json(c));
  write(`Locate ${b.place}`, () => locatePlace(b.place, b.latitude, b.longitude));
  return c.json(b);
});
features.delete("/places", async (c) => {
  const b = z.object({ place: z.string() }).parse(await json(c));
  write(`Remove location for ${b.place}`, () => unlocatePlace(b.place));
  return c.json({ deleted: true });
});
features.get("/timeline", (c) =>
  c.json(
    allPersons()
      .flatMap((p) => {
        const d = parseDate(p.dob);
        return d ? [{ pid: p.pid, name: p.name, date: p.dob!, place: p.place, ...d }] : [];
      })
      .sort(
        (a, b) =>
          a.year - b.year ||
          (a.month ?? 0) - (b.month ?? 0) ||
          (a.day ?? 0) - (b.day ?? 0) ||
          a.name.localeCompare(b.name),
      ),
  ),
);
features.get("/birthdays", (c) => {
  const on = c.req.query("on") ?? new Date().toISOString().slice(0, 10);
  const parsed = parseDate(on);
  if (!parsed?.day) return c.json({ error: "on must be a valid YYYY-MM-DD date" }, 400);
  const days = z.coerce
    .number()
    .int()
    .min(1)
    .max(366)
    .parse(c.req.query("days") ?? 90);
  const today = new Date(`${on}T12:00:00Z`);
  const results = allPersons()
    .flatMap((p) => {
      const d = parseDate(p.dob);
      if (!d?.day || !d.month || p.alive !== true || d.year > parsed.year) return [];
      const occurrence = (year: number) => {
        const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
        return new Date(
          Date.UTC(year, d.month! - 1, d.month === 2 && d.day === 29 && !leap ? 28 : d.day, 12),
        );
      };
      let next = occurrence(parsed.year);
      if (next < today) next = occurrence(parsed.year + 1);
      const daysAway = Math.round((next.getTime() - today.getTime()) / 86400000);
      return daysAway < days
        ? [
            {
              pid: p.pid,
              name: p.name,
              date: next.toISOString().slice(0, 10),
              daysAway,
              age: next.getUTCFullYear() - d.year,
              birthMonth: d.month,
              birthDay: d.day,
            },
          ]
        : [];
    })
    .sort((a, b) => a.daysAway - b.daysAway || a.name.localeCompare(b.name));
  return c.json(results);
});

features.get("/backups", (c) => c.json(listBackups()));
features.post("/backups", (c) => c.json({ filename: createBackup().filename }, 201));
features.get("/backups/:filename", (c) => {
  const name = c.req.param("filename");
  const bytes = readBackup(name);
  if (!bytes) return c.json({ error: "Backup not found" }, 404);
  c.header("Content-Type", "application/vnd.sqlite3");
  c.header("Content-Disposition", `attachment; filename="${name}"`);
  return c.body(new Uint8Array(bytes));
});
