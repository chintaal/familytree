import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import { getPerson } from "../db/db.ts";
import { getAttachment } from "../db/features.ts";
import {
  citationsOf,
  hasCitation,
  removeCitation,
  removeSource,
  saveCitation,
  saveSource,
  source,
  sources,
} from "../db/citations.ts";
import { change } from "../services/history.ts";

const sourceInput = z.object({
  title: z.string().trim().min(1).max(500),
  details: z.string().trim().max(4000).default(""),
  attachmentId: z.uuid().nullable().default(null),
});
const citationInput = z.object({
  claim: z.enum(["dob", "place", "fatherPid", "motherPid"]),
  claimValue: z.string().min(1),
  sourceId: z.uuid(),
  locator: z.string().trim().max(500).default(""),
  note: z.string().trim().max(4000).default(""),
});

export function citationRoutes(invalidateAll: () => void) {
  const routes = new Hono();
  const write = (summary: string, fn: () => void) => {
    change(summary, fn);
    invalidateAll();
  };
  routes.get("/sources", (c) => c.json(sources()));
  routes.post("/sources", async (c) => {
    const input = sourceInput.parse(await c.req.json().catch(() => null));
    if (input.attachmentId && !getAttachment(input.attachmentId))
      return c.json({ error: "Attachment not found" }, 404);
    const item = { ...input, id: randomUUID() };
    write(`Add source: ${item.title}`, () => saveSource(item));
    return c.json(item, 201);
  });
  routes.put("/sources/:id", async (c) => {
    const input = sourceInput.parse(await c.req.json().catch(() => null));
    const id = c.req.param("id");
    if (!source(id)) return c.json({ error: "Source not found" }, 404);
    if (input.attachmentId && !getAttachment(input.attachmentId))
      return c.json({ error: "Attachment not found" }, 404);
    const item = { ...input, id };
    write(`Edit source: ${item.title}`, () => saveSource(item));
    return c.json(item);
  });
  routes.delete("/sources/:id", (c) => {
    const item = source(c.req.param("id"));
    if (!item) return c.json({ error: "Source not found" }, 404);
    write(`Remove source: ${item.title}`, () => removeSource(item.id));
    return c.json({ deleted: true });
  });

  routes.get("/persons/:pid/citations", (c) => {
    const pid = c.req.param("pid");
    const person = getPerson(pid);
    if (!person) return c.json({ error: "Person not found" }, 404);
    return c.json(
      citationsOf(pid).flatMap((item) => {
        const claimValue = person[item.claim];
        return claimValue ? [{ ...item, claimValue }] : [];
      }),
    );
  });
  const putCitation = async (c: Context, pid: string, id?: string) => {
    const { claimValue, ...input } = citationInput.parse(await c.req.json().catch(() => null));
    const person = getPerson(pid);
    if (!person) return c.json({ error: "Person not found" }, 404);
    if (person[input.claim] !== claimValue)
      return c.json(
        { error: "The claim changed or is missing. Reload the profile and try again." },
        409,
      );
    if (id && !hasCitation(pid, id)) return c.json({ error: "Citation not found" }, 404);
    if (!source(input.sourceId)) return c.json({ error: "Source not found" }, 404);
    const item = { ...input, pid, id: id ?? randomUUID() };
    write(`${id ? "Edit" : "Add"} citation for ${pid}`, () => saveCitation(item));
    return c.json({ ...item, claimValue }, id ? 200 : 201);
  };
  routes.post("/persons/:pid/citations", (c) => putCitation(c, c.req.param("pid")));
  routes.put("/persons/:pid/citations/:id", (c) =>
    putCitation(c, c.req.param("pid"), c.req.param("id")),
  );
  routes.delete("/persons/:pid/citations/:id", (c) => {
    const { pid, id } = c.req.param();
    if (!hasCitation(pid, id)) return c.json({ error: "Citation not found" }, 404);
    write(`Remove citation for ${pid}`, () => removeCitation(pid, id));
    return c.json({ deleted: true });
  });
  return routes;
}
