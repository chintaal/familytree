import { Hono } from "hono";
import { z } from "zod";
import type { Person } from "@ft/shared";
import {
  getPerson,
  allPersons,
  searchPersons,
  insertPerson,
  updatePerson,
  deletePerson,
  nextPid,
  getMeta,
} from "../db/db.ts";
import {
  personView,
  relativesOf,
  descendantTree,
  ancestorTree,
  cousinsOf,
  relationship,
  statistics,
  qualityReport,
  graphData,
} from "../services/genealogy.ts";
import { importWorkbook } from "../excel/import.ts";
import { exportXlsm, exportXlsx, exportCsv, exportGedcom } from "../excel/export.ts";

export const api = new Hono();

api.get("/health", (c) => c.json({ ok: true, persons: allPersons().length }));

api.get("/meta", (c) =>
  c.json({
    sourceFilename: getMeta("source_filename"),
    importedAt: getMeta("imported_at"),
    persons: allPersons().length,
  }),
);

// ---- persons ----
api.get("/persons", (c) => {
  const q = c.req.query("q");
  const limit = Number(c.req.query("limit") ?? 50);
  if (q && q.trim()) return c.json(searchPersons(q.trim(), limit));
  return c.json(allPersons());
});

api.get("/persons/:pid", (c) => {
  const v = personView(c.req.param("pid"));
  return v ? c.json(v) : c.json({ error: "not found" }, 404);
});

api.get("/persons/:pid/relatives", (c) => {
  const r = relativesOf(c.req.param("pid"));
  return r ? c.json(r) : c.json({ error: "not found" }, 404);
});

const personInput = z.object({
  name: z.string().min(1),
  gender: z.enum(["M", "F", "U"]).optional(),
  dob: z.string().nullable().optional(),
  fatherPid: z.string().nullable().optional(),
  motherPid: z.string().nullable().optional(),
  spousePid: z.string().nullable().optional(),
  siblingNumber: z.number().nullable().optional(),
  identity: z.boolean().nullable().optional(),
  alive: z.boolean().nullable().optional(),
  whoseSide: z.string().nullable().optional(),
  place: z.string().nullable().optional(),
  comment: z.string().nullable().optional(),
});

api.post("/persons", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = personInput.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  const d = parsed.data;
  const person: Person = {
    pid: nextPid(),
    sortOrder: null,
    name: d.name,
    gender: d.gender ?? "U",
    dob: d.dob ?? null,
    fatherPid: d.fatherPid ?? null,
    motherPid: d.motherPid ?? null,
    spousePid: d.spousePid ?? null,
    siblingNumber: d.siblingNumber ?? null,
    identity: d.identity ?? null,
    alive: d.alive ?? null,
    whoseSide: d.whoseSide ?? null,
    place: d.place ?? null,
    comment: d.comment ?? null,
  };
  insertPerson(person);
  return c.json(personView(person.pid), 201);
});

api.put("/persons/:pid", async (c) => {
  const pid = c.req.param("pid");
  if (!getPerson(pid)) return c.json({ error: "not found" }, 404);
  const body = await c.req.json().catch(() => null);
  const parsed = personInput.partial().safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  updatePerson(pid, parsed.data as Partial<Person>);
  return c.json(personView(pid));
});

api.delete("/persons/:pid", (c) => {
  const ok = deletePerson(c.req.param("pid"));
  return c.json({ deleted: ok }, ok ? 200 : 404);
});

// ---- views ----
api.get("/tree/:pid", (c) => {
  const depth = Number(c.req.query("depth") ?? 6);
  const t = descendantTree(c.req.param("pid"), depth);
  return t ? c.json(t) : c.json({ error: "not found" }, 404);
});

api.get("/ancestors/:pid", (c) => {
  const gen = Number(c.req.query("gen") ?? 6);
  const t = ancestorTree(c.req.param("pid"), gen);
  return t ? c.json(t) : c.json({ error: "not found" }, 404);
});

api.get("/cousins/:pid", (c) => c.json(cousinsOf(c.req.param("pid"))));

api.get("/relationship", (c) => {
  const from = c.req.query("from");
  const to = c.req.query("to");
  if (!from || !to) return c.json({ error: "from & to required" }, 400);
  return c.json(relationship(from, to));
});

api.get("/stats", (c) => c.json(statistics()));
api.get("/quality", (c) => c.json(qualityReport()));
api.get("/graph", (c) => c.json(graphData(c.req.query("side") || undefined)));

// ---- import / export ----
api.post("/import", async (c) => {
  const body = await c.req.parseBody();
  const file = body["file"];
  if (!(file instanceof File)) return c.json({ error: "no file uploaded (field 'file')" }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    const report = importWorkbook(bytes, file.name);
    return c.json(report);
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});

api.get("/export", (c) => {
  const format = c.req.query("format") ?? "xlsm";
  const base = "family-tree";
  if (format === "csv") {
    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", `attachment; filename="${base}.csv"`);
    return c.body(exportCsv());
  }
  if (format === "gedcom" || format === "ged") {
    c.header("Content-Type", "text/plain; charset=utf-8");
    c.header("Content-Disposition", `attachment; filename="${base}.ged"`);
    return c.body(exportGedcom());
  }
  if (format === "xlsx") {
    const buf = exportXlsx();
    c.header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    c.header("Content-Disposition", `attachment; filename="${base}.xlsx"`);
    return c.body(buf);
  }
  // default: faithful .xlsm twin
  const buf = exportXlsm();
  c.header("Content-Type", "application/vnd.ms-excel.sheet.macroEnabled.12");
  c.header("Content-Disposition", `attachment; filename="${base}.xlsm"`);
  return c.body(buf);
});
