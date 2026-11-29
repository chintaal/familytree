import { Hono } from "hono";
import { z } from "zod";
import { recoveryPlan, undoPersonEdit } from "../db/recovery.ts";
import { restoreBefore } from "../db/history.ts";
import { reviewToken } from "../services/review-token.ts";

export function recoveryRoutes(invalidateAll: () => void) {
  const routes = new Hono();
  const readId = z.coerce.number().int().positive();
  routes.get("/history/:id/preview", (c) => {
    const id = readId.parse(c.req.param("id"));
    return c.json({ id, token: reviewToken("restore", id), ...recoveryPlan(id) });
  });
  routes.post("/history/:id/restore", async (c) => {
    const id = readId.parse(c.req.param("id"));
    const body = z
      .strictObject({
        confirm: z.literal(true),
        token: z.string(),
        scope: z.enum(["family", "person"]),
      })
      .parse(await c.req.json());
    if (body.token !== reviewToken("restore", id))
      return c.json({ error: "The family has changed. Review this restore again." }, 409);
    if (body.scope === "family") restoreBefore(id);
    else undoPersonEdit(id);
    invalidateAll();
    return c.json({ restored: true });
  });
  return routes;
}
