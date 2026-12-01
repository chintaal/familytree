import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { FieldDefinition, CustomFieldValue } from "@ft/shared";
import {
  addCustomField,
  fieldCatalog,
  fieldValues,
  personCustomFields,
  setFieldValue,
} from "../db/custom-fields.ts";
import { getPerson } from "../db/db.ts";
import { parseDate } from "../services/dates.ts";
import { change } from "../services/history.ts";

const fieldInput = z.strictObject({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(["text", "longText", "date", "number", "boolean", "choice"]),
  options: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
});
const scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const valueInput = z.strictObject({ value: scalar, previous: scalar });
function validateValue(
  field: FieldDefinition,
  value: CustomFieldValue | null,
): CustomFieldValue | null {
  if (value === null) return null;
  switch (field.kind) {
    case "boolean":
      return z.boolean().parse(value);
    case "number":
      return z.number().finite().parse(value);
    case "choice":
      if (!field.options.some((option) => option.id === value))
        throw new Error("Choose a listed option");
      return value;
    case "date": {
      const date = z.string().trim().parse(value);
      if (!parseDate(date)) throw new Error("Enter a valid year, year-month or full calendar date");
      return date;
    }
    default:
      return z
        .string()
        .trim()
        .min(1)
        .max(field.kind === "longText" ? 4000 : 250)
        .parse(value);
  }
}

export function customFieldRoutes(invalidateAll: () => void) {
  const routes = new Hono();
  routes.get("/custom-fields", (c) => c.json(fieldCatalog()));
  routes.get("/custom-values", (c) => c.json(fieldValues()));
  routes.get("/persons/:pid/custom-fields", (c) => {
    const pid = c.req.param("pid");
    return getPerson(pid)
      ? c.json(personCustomFields(pid))
      : c.json({ error: "Person not found" }, 404);
  });
  routes.post("/custom-fields", async (c) => {
    const input = fieldInput.parse(await c.req.json());
    if ((input.kind === "choice") !== input.options.length > 0)
      throw new Error("Supply options for choice fields only");
    if (
      new Set(input.options.map((v) => v.normalize("NFKC").toLowerCase())).size !==
      input.options.length
    )
      throw new Error("Each option must be distinct");
    const field = {
      ...input,
      id: randomUUID(),
      options: input.options.map((label) => ({ id: randomUUID(), label })),
    };
    change(`Create field: ${field.name}`, () => {
      if (!addCustomField(field))
        throw new HTTPException(409, { message: "A field with this name already exists" });
    });
    invalidateAll();
    return c.json(field, 201);
  });
  routes.put("/persons/:pid/custom-fields/:id", async (c) => {
    const { pid, id } = c.req.param();
    const input = valueInput.parse(await c.req.json());
    if (!getPerson(pid)) return c.json({ error: "Person not found" }, 404);
    const field = personCustomFields(pid).find((item) => item.id === id);
    if (!field) return c.json({ error: "Field not found" }, 404);
    if (field.value !== input.previous)
      return c.json({ error: "The value has changed. Reload the profile to review it." }, 409);
    const value = validateValue(field, input.value);
    if (value !== field.value) {
      change(`Edit ${field.name} for ${pid}`, () => setFieldValue(pid, field, value));
      invalidateAll();
    }
    return c.json({ ...field, value });
  });
  return routes;
}
