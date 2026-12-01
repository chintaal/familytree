import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { getPerson } from "../db/db.ts";
import { source } from "../db/citations.ts";
import {
  usesOfSource,
  personNames,
  saveName,
  lifeEvents,
  saveEvent,
  familyLinks,
  saveFamilyLink,
  researchNotes,
  saveResearch,
  ownsRecord,
  deleteRecord,
} from "../db/life-records.ts";
import type { RecordTable } from "../db/life-records.ts";
import { change } from "../services/history.ts";
import { chronology } from "../services/chronology.ts";
import { eventDate } from "../services/event-dates.ts";
import { parseDate } from "../services/dates.ts";

const short = z.string().trim().max(300).default("");
const long = z.string().trim().max(12000).default("");
const title = z.string().trim().min(1).max(500);
const date = z
  .string()
  .trim()
  .max(160)
  .refine((v) => !/^\d{4}(?:-\d{2}){0,2}$/.test(v) || !!parseDate(v), "Enter a valid calendar date")
  .default("");
const evidence = z
  .array(z.strictObject({ sourceId: z.uuid(), locator: short }))
  .max(80)
  .default([]);
const nameInput = z.strictObject({
  name: title,
  kind: z.enum([
    "birth",
    "married",
    "adopted",
    "nickname",
    "alternate script",
    "transliteration",
    "other",
  ]),
  language: short,
  script: short,
  usedFrom: date,
  usedUntil: date,
});
const eventInput = z.strictObject({
  kind: z.enum([
    "birth",
    "naming",
    "adoption",
    "residence",
    "migration",
    "household",
    "education",
    "occupation",
    "marriage",
    "death",
    "funeral",
    "burial",
    "cremation",
    "other",
  ]),
  title,
  date,
  endDate: date,
  place: short,
  description: long,
  preferred: z.boolean().default(false),
  preferenceReason: long,
  participants: z
    .array(z.strictObject({ pid: title, role: title }))
    .max(100)
    .default([]),
  evidence,
});
const linkInput = z.strictObject({
  parentPid: title,
  childPid: title,
  kind: z.enum(["adoptive", "step", "foster", "guardian"]),
  startDate: date,
  endDate: date,
  note: long,
  sourceId: z.uuid().nullable().default(null),
});
const noteInput = z.strictObject({
  kind: z.enum(["question", "story"]),
  title,
  body: long,
  conclusion: long,
  status: z.enum(["open", "resolved"]).default("open"),
  language: short,
  narrator: short,
  recorder: short,
  recordedOn: date,
  evidence,
});
function requirePerson(pid: string) {
  if (!getPerson(pid)) throw new HTTPException(404, { message: "Person not found" });
}
function checkDates(from: string, to: string) {
  const start = eventDate(from).from,
    end = eventDate(to).to;
  if (start && end && end < start) throw new Error("The end date precedes the start date");
}
function checkReferences(refs: { sourceId: string; locator: string }[]) {
  for (const ref of refs)
    if (!source(ref.sourceId)) throw new Error("A selected source is no longer available");
  if (new Set(refs.map((r) => JSON.stringify([r.sourceId, r.locator]))).size !== refs.length)
    throw new Error("Each source and locator must be distinct");
}
export function lifeRecordRoutes(invalidateAll: () => void) {
  const routes = new Hono();
  routes.get("/life-events", (c) => c.json(lifeEvents()));
  routes.get("/sources/:id/uses", (c) => {
    const id = c.req.param("id");
    return source(id) ? c.json(usesOfSource(id)) : c.json({ error: "Source not found" }, 404);
  });
  routes.get("/chronology", (c) => c.json(chronology()));
  function mount<T>(
    path: string,
    table: RecordTable,
    list: (pid: string) => unknown,
    schema: z.ZodType<T>,
    persist: (pid: string, id: string, input: T) => void,
  ) {
    const base = "/persons/:pid/" + path;
    routes.get(base, (c) => {
      const pid = c.req.param("pid")!;
      requirePerson(pid);
      return c.json(list(pid));
    });
    const put = async (c: Context) => {
      const pid = c.req.param("pid")!,
        oldId = c.req.param("id"),
        id = oldId ?? randomUUID();
      const input = schema.parse(await c.req.json());
      requirePerson(pid);
      if (oldId && !ownsRecord(table, pid, id))
        throw new HTTPException(404, { message: "Record not found on this profile" });
      change(`${oldId ? "Edit" : "Add"} ${path} for ${pid}`, () => persist(pid, id, input));
      invalidateAll();
      return c.json({ id }, oldId ? 200 : 201);
    };
    routes.post(base, put);
    routes.put(base + "/:id", put);
    routes.delete(base + "/:id", (c) => {
      const pid = c.req.param("pid")!,
        id = c.req.param("id")!;
      if (!ownsRecord(table, pid, id))
        return c.json({ error: "Record not found on this profile" }, 404);
      change(`Remove ${path} for ${pid}`, () => deleteRecord(table, id));
      invalidateAll();
      return c.json({ deleted: true });
    });
  }
  mount("names", "person_name", personNames, nameInput, (pid, id, n) => {
    checkDates(n.usedFrom, n.usedUntil);
    saveName({ ...n, id, pid });
  });
  mount("events", "life_event", lifeEvents, eventInput, (pid, id, e) => {
    checkDates(e.date, e.endDate);
    if (new Set([pid, ...e.participants.map((p) => p.pid)]).size !== e.participants.length + 1)
      throw new Error("List each additional participant once");
    for (const p of e.participants) requirePerson(p.pid);
    checkReferences(e.evidence);
    saveEvent({ ...e, id, pid });
  });
  mount("family-links", "family_link", familyLinks, linkInput, (pid, id, link) => {
    if (link.parentPid === link.childPid || ![link.parentPid, link.childPid].includes(pid))
      throw new Error("Choose two different people, including this person");
    requirePerson(link.parentPid);
    requirePerson(link.childPid);
    if (link.sourceId && !source(link.sourceId)) throw new Error("Source not found");
    checkDates(link.startDate, link.endDate);
    saveFamilyLink({ ...link, id });
  });
  mount("research", "research_note", researchNotes, noteInput, (pid, id, n) => {
    checkReferences(n.evidence);
    saveResearch({ ...n, id, pid });
  });
  return routes;
}
