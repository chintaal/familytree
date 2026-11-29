import { randomUUID } from "node:crypto";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { getPerson } from "../db/db.ts";
import { getAttachment } from "../db/features.ts";
import {
  addAlbum,
  addTag,
  albums,
  getPortrait,
  chartPortraits,
  linkPhoto,
  photos,
  removeAlbum,
  removeTag,
  savePhotoDetails,
  savePortrait,
} from "../db/photos.ts";
import { change } from "../db/history.ts";
import { photoPreview } from "../services/photo-preview.ts";
import type { PhotoRect } from "@ft/shared";

const fraction = z.number().min(0).max(1);
const rect = z
  .object({ x: fraction, y: fraction, width: fraction.positive(), height: fraction.positive() })
  .refine(
    (r) => r.x + r.width <= 1.0000001 && r.y + r.height <= 1.0000001,
    "Rectangle must fit inside the photo",
  );
const details = z.object({
  title: z.string().trim().max(300),
  description: z.string().trim().max(4000),
  photographer: z.string().trim().max(300),
  taken: z.string().trim().max(120),
  scanned: z.string().trim().max(120),
  place: z.string().trim().max(500),
  credit: z.string().trim().max(1000),
  rights: z.string().trim().max(1000),
});
const tag = z.object({
  pid: z.string().min(1).nullable(),
  name: z.string().trim().max(300),
  status: z.enum(["identified", "unidentified", "disputed"]),
  rect: rect.nullable(),
});

function ensurePhoto(id: string) {
  if (!getAttachment(id)?.mime.startsWith("image/"))
    throw new Error("Choose an existing photograph");
}
async function preview(c: Context, id: string, width: number, crop: PhotoRect | null) {
  try {
    const bytes = await photoPreview(id, width, crop);
    if (!bytes) return c.json({ error: "Photo not found" }, 404);
    c.header("Content-Type", "image/webp");
    return c.body(new Uint8Array(bytes));
  } catch {
    return c.json(
      { error: "A preview is unavailable. The original can still be downloaded." },
      422,
    );
  }
}
export function photoRoutes(invalidateAll: () => void) {
  const routes = new Hono();
  routes.get("/portraits", (c) => c.json(chartPortraits()));
  function write(summary: string, fn: () => void) {
    change(summary, fn);
    invalidateAll();
  }
  routes.get("/photos", (c) => c.json(photos(c.req.query("pid"))));
  routes.get("/photos/:id/preview", (c) =>
    preview(c, c.req.param("id"), c.req.query("size") === "reading" ? 1600 : 400, null),
  );
  routes.get("/albums", (c) => c.json(albums()));
  routes.post("/albums", async (c) => {
    const { title } = z
      .object({ title: z.string().trim().min(1).max(200) })
      .parse(await c.req.json());
    const album = { id: randomUUID(), title };
    write(`Create album: ${title}`, () => addAlbum(album));
    return c.json(album, 201);
  });
  routes.delete("/albums/:id", (c) => {
    write("Remove photo album", () => removeAlbum(c.req.param("id")));
    return c.json({ deleted: true });
  });
  routes.put("/photos/:id/details", async (c) => {
    const data = details.parse(await c.req.json());
    const id = c.req.param("id");
    ensurePhoto(id);
    write("Update photo description", () => savePhotoDetails(id, data));
    return c.json({ updated: true });
  });
  routes.post("/photos/:id/tags", async (c) => {
    const data = tag.parse(await c.req.json());
    const id = c.req.param("id");
    ensurePhoto(id);
    if (data.pid && !getPerson(data.pid)) return c.json({ error: "Person not found" }, 404);
    if (data.status === "identified" && !data.pid) throw new Error("Choose the identified person");
    if (data.status === "unidentified" && data.pid)
      throw new Error("Leave the person blank for an unidentified subject");
    if (!data.pid && !data.name) throw new Error("Describe the unidentified or disputed subject");
    const result = { ...data, id: randomUUID() };
    write("Tag photo subject", () => addTag(id, result));
    return c.json(result, 201);
  });
  routes.delete("/photos/:id/tags/:tag", (c) => {
    write("Remove photo tag", () => removeTag(c.req.param("id"), c.req.param("tag")));
    return c.json({ deleted: true });
  });
  routes.on(["PUT", "DELETE"], "/photos/:id/links/:kind/:linked", (c) => {
    const { id, linked } = c.req.param();
    const kind = z.enum(["album", "event"]).parse(c.req.param("kind"));
    ensurePhoto(id);
    const add = c.req.method === "PUT";
    write(`${add ? "Link" : "Unlink"} photo and ${kind}`, () => linkPhoto(id, kind, linked, add));
    return c.json({ updated: true });
  });
  routes.get("/persons/:pid/portrait", (c) => {
    if (!getPerson(c.req.param("pid"))) return c.json({ error: "Person not found" }, 404);
    return c.json(getPortrait(c.req.param("pid")));
  });
  routes.put("/persons/:pid/portrait", async (c) => {
    const data = z
      .object({ attachmentId: z.string().min(1).nullable(), crop: rect.nullable().default(null) })
      .parse(await c.req.json());
    const pid = c.req.param("pid");
    if (!getPerson(pid)) return c.json({ error: "Person not found" }, 404);
    write(`Choose portrait for ${pid}`, () => savePortrait(pid, data.attachmentId, data.crop));
    return c.json(getPortrait(pid));
  });
  routes.get("/persons/:pid/portrait/image", (c) => {
    const portrait = getPortrait(c.req.param("pid"));
    return portrait
      ? preview(c, portrait.attachmentId, 320, portrait.crop)
      : c.json({ error: "No portrait selected" }, 404);
  });
  return routes;
}
