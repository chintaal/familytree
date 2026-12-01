import { Hono } from "hono";
import { features } from "./features.ts";
import { change } from "../services/history.ts";
import { personInput, validatePerson } from "../services/validation.ts";
import { setPrimarySpouse } from "../services/marriages.ts";
import { transfers } from "./transfers.ts";
import { customFieldRoutes } from "./custom-fields.ts";
import { photoRoutes } from "./photos.ts";
import { lifeRecordRoutes } from "./life-records.ts";
import { citationRoutes } from "./citations.ts";
import { z } from "zod";
import type { Person, PersonView, MarriageRow } from "@ft/shared";
import {
  getPerson,
  allPersons,
  searchPersons,
  insertPerson,
  updatePerson,
  deletePerson,
  nextPid,
  getMeta,
  allMarriages,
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
  invalidateIndex,
  getDataVersion,
  getIndex,
} from "../services/genealogy.ts";
import { getDerived, invalidateDerived } from "../services/derived.ts";
import { rollupsFor, subtreeStats } from "../services/kinship.ts";

export const api = new Hono();
api.route("/", features);

function invalidateAll(): void {
  invalidateIndex();
  invalidateDerived();
}

api.route("/", citationRoutes(invalidateAll));
api.route("/", customFieldRoutes(invalidateAll));
api.route("/", lifeRecordRoutes(invalidateAll));
api.route("/", photoRoutes(invalidateAll));

function enrichPerson(pv: Omit<PersonView, "generation" | "clusterId">): PersonView {
  const derived = getDerived();
  return {
    ...pv,
    generation: derived.generationOf.get(pv.pid) ?? 0,
    clusterId: derived.clusterOf.get(pv.pid) ?? -1,
  };
}

api.get("/health", (c) => c.json({ ok: true, persons: allPersons().length }));

api.get("/meta", (c) =>
  c.json({
    sourceFilename: getMeta("source_filename"),
    importedAt: getMeta("imported_at"),
    persons: allPersons().length,
    dataVersion: getDataVersion(),
  }),
);

// ---- persons ----
api.get("/persons", (c) => {
  const q = c.req.query("q");
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(50000)
    .parse(c.req.query("limit") ?? 50);
  const gender = c.req.query("gender");
  const alive = c.req.query("alive");
  const side = c.req.query("side");
  const generation = c.req.query("generation");
  const hasChildren = c.req.query("hasChildren");

  let list = q && q.trim() ? searchPersons(q.trim(), 50000) : allPersons();

  if (gender) list = list.filter((p) => p.gender === gender);
  if (alive === "true") list = list.filter((p) => p.alive === true);
  else if (alive === "false") list = list.filter((p) => p.alive === false);
  if (side) list = list.filter((p) => p.whoseSide === side);
  if (generation !== undefined && generation !== "") {
    const derived = getDerived();
    const g = z.coerce.number().int().min(0).max(50000).parse(generation);
    list = list.filter((p) => (derived.generationOf.get(p.pid) ?? 0) === g);
  }
  if (hasChildren === "true")
    list = list.filter((p) => (getIndex().kids.get(p.pid)?.length ?? 0) > 0);
  else if (hasChildren === "false")
    list = list.filter((p) => (getIndex().kids.get(p.pid)?.length ?? 0) === 0);

  return c.json(q?.trim() || c.req.query("limit") ? list.slice(0, limit) : list);
});

api.get("/persons/:pid", (c) => {
  const v = personView(c.req.param("pid"));
  return v ? c.json(enrichPerson(v)) : c.json({ error: "not found" }, 404);
});

api.get("/persons/:pid/rollups", (c) => {
  const r = rollupsFor(c.req.param("pid"));
  return r ? c.json(r) : c.json({ error: "not found" }, 404);
});

api.get("/persons/:pid/relatives", (c) => {
  const r = relativesOf(c.req.param("pid"));
  return r ? c.json(r) : c.json({ error: "not found" }, 404);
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
  validatePerson(person);
  change(`Add ${person.name} (${person.pid})`, () => {
    insertPerson(person);
    setPrimarySpouse(person.pid, null, person.spousePid);
  });
  invalidateAll();
  return c.json(enrichPerson(personView(person.pid)!), 201);
});

function savePersonUpdate(existing: Person, patch: z.infer<typeof personPatch>): PersonView {
  const { pid } = existing;
  if (Object.entries(patch).every(([key, value]) => existing[key as keyof Person] === value))
    return enrichPerson(personView(pid)!);
  const merged = { ...existing, ...patch };
  validatePerson(merged);
  change(`Edit ${existing.name} (${pid})`, () => {
    updatePerson(pid, patch);
    setPrimarySpouse(pid, existing.spousePid, merged.spousePid);
  });
  invalidateAll();
  return enrichPerson(personView(pid)!);
}

const personPatch = personInput.partial();
const reviewedPersonPatch = z.strictObject({
  changes: personPatch.strict(),
  previous: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
});

api.put("/persons/:pid", async (c) => {
  const body = await c.req.json().catch(() => null);
  const existing = getPerson(c.req.param("pid"));
  if (!existing) return c.json({ error: "Person not found" }, 404);
  const parsed = personPatch.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  return c.json(savePersonUpdate(existing, parsed.data));
});

api.patch("/persons/:pid", async (c) => {
  const { changes, previous } = reviewedPersonPatch.parse(await c.req.json());
  const keys = Object.keys(changes) as (keyof typeof changes)[];
  if (
    keys.length !== Object.keys(previous).length ||
    keys.some((key) => !Object.hasOwn(previous, key))
  )
    return c.json({ error: "Provide the previous value for every edited field" }, 400);
  const existing = getPerson(c.req.param("pid"));
  if (!existing) return c.json({ error: "Person not found" }, 404);
  if (keys.some((key) => existing[key] !== previous[key] && existing[key] !== changes[key]))
    return c.json(
      {
        error: "An edited field changed elsewhere. Reopen the editor to review the latest record.",
      },
      409,
    );
  return c.json(savePersonUpdate(existing, changes));
});

api.delete("/persons/:pid", (c) => {
  const pid = c.req.param("pid");
  if (!getPerson(pid)) return c.json({ error: "Person not found" }, 404);
  const ok = change(`Delete ${getPerson(pid)!.name} (${pid})`, () => deletePerson(pid));
  if (ok) invalidateAll();
  return c.json({ deleted: ok }, ok ? 200 : 404);
});

// ---- views ----
api.get("/tree/:pid", (c) => {
  const depth = z.coerce
    .number()
    .int()
    .min(0)
    .max(15)
    .parse(c.req.query("depth") ?? 6);
  const t = descendantTree(c.req.param("pid"), depth);
  return t ? c.json(t) : c.json({ error: "not found" }, 404);
});

api.get("/ancestors/:pid", (c) => {
  const gen = z.coerce
    .number()
    .int()
    .min(0)
    .max(12)
    .parse(c.req.query("gen") ?? 6);
  const t = ancestorTree(c.req.param("pid"), gen);
  return t ? c.json(t) : c.json({ error: "not found" }, 404);
});

api.get("/cousins/:pid", (c) => c.json(cousinsOf(c.req.param("pid"))));

api.get("/relationship", (c) => {
  const from = c.req.query("from");
  const to = c.req.query("to");
  if (!from || !to) return c.json({ error: "from & to required" }, 400);
  if (!getPerson(from) || !getPerson(to)) return c.json({ error: "Person not found" }, 404);
  return c.json(relationship(from, to));
});

api.get("/stats", (c) => c.json(statistics()));
api.get("/quality", (c) => c.json(qualityReport()));

api.get("/graph", (c) => {
  const side = c.req.query("side") || undefined;
  const clusterParam = c.req.query("cluster");
  const genParam = c.req.query("generation");
  const base = graphData(side);
  const derived = getDerived();

  let nodes = base.nodes.map((n) => ({
    ...n,
    generation: derived.generationOf.get(n.id) ?? 0,
    clusterId: derived.clusterOf.get(n.id) ?? -1,
  }));
  if (clusterParam !== undefined && clusterParam !== "") {
    const cid = z.coerce.number().int().min(0).parse(clusterParam);
    nodes = nodes.filter((n) => n.clusterId === cid);
  }
  if (genParam !== undefined && genParam !== "") {
    const g = z.coerce.number().int().min(0).parse(genParam);
    nodes = nodes.filter((n) => n.generation === g);
  }
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = base.edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));
  return c.json({ nodes, edges });
});

// ---- clusters & marriages ----
api.get("/clusters", (c) => c.json(getDerived().clusters));

/** Cheap {pid, generation, clusterId} lookup for every person — lets the web app
 * color-by-family/generation in views (tree/pedigree/fan) whose base payload
 * (TreeNode/AncestorNode) doesn't carry cluster membership. */
api.get("/person-index", (c) => {
  const derived = getDerived();
  const rows = allPersons().map((p) => ({
    pid: p.pid,
    generation: derived.generationOf.get(p.pid) ?? 0,
    clusterId: derived.clusterOf.get(p.pid) ?? -1,
  }));
  return c.json(rows);
});

api.get("/subtree/:pid/stats", (c) => {
  const r = subtreeStats(c.req.param("pid"));
  return r ? c.json(r) : c.json({ error: "not found" }, 404);
});

api.get("/marriages", (c) => {
  const derived = getDerived();
  const rows: MarriageRow[] = allMarriages().map((m) => {
    const a = getPerson(m.partnerA);
    const b = getPerson(m.partnerB);
    return {
      id: m.id,
      partnerA: m.partnerA,
      partnerB: m.partnerB,
      isPrimary: m.isPrimary,
      date: m.date,
      place: m.place,
      status: m.status,
      sideA: a?.whoseSide ?? null,
      sideB: b?.whoseSide ?? null,
      clusterId: derived.clusterOf.get(m.partnerA) ?? null,
    };
  });
  return c.json(rows);
});

// File transfers share the same validation, preview and undo rules across formats.
api.route("/", transfers);
