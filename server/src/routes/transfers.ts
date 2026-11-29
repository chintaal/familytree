import { Hono } from "hono";
import { privateCopies } from "./private-copy.ts";
import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import type { ImportPreview } from "@ft/shared";
import { MAX_UPLOAD_BYTES } from "../config.ts";
import { allPersons } from "../db/db.ts";
import { latestHistoryEntry } from "../db/transfers.ts";
import { databaseRevision } from "../db/revision.ts";
import { inspectImportColumns, parseWorkbook } from "../excel/import.ts";
import { parseGedcom } from "../excel/gedcom.ts";
import { applyImport } from "../excel/dataset.ts";
import { applyImportUpdates, planImportUpdates } from "../services/import-updates.ts";
import { exportXlsm, exportXlsx, exportCsv, exportGedcom } from "../excel/export.ts";
import { restoreBefore } from "../services/history.ts";
import { invalidateIndex } from "../services/genealogy.ts";
import { invalidateDerived } from "../services/derived.ts";

export const transfers = new Hono();
transfers.route("/", privateCopies);
const secret = randomBytes(32);
function token(kind: string, filename: string, bytes: Uint8Array | string): string {
  return createHmac("sha256", secret)
    .update(kind)
    .update("\0")
    .update(filename)
    .update("\0")
    .update(bytes)
    .update(databaseRevision())
    .digest("hex");
}
function invalidate() {
  invalidateIndex();
  invalidateDerived();
}

transfers.post("/import/columns", async (c) => {
  const form = await c.req.parseBody();
  const file = form.file;
  if (!(file instanceof File) || !/\.(csv|xlsx)$/i.test(file.name))
    return c.json({ error: "Column mapping supports CSV and XLSX add/update only." }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: "File exceeds the 25 MB limit" }, 413);
  return c.json(inspectImportColumns(new Uint8Array(await file.arrayBuffer()), file.name));
});

transfers.post("/import", async (c) => {
  try {
    const body = await c.req.parseBody({ all: true });
    const file = body.file;
    if (!(file instanceof File))
      return c.json({ error: "Choose a file to import (field 'file')" }, 400);
    if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: "File exceeds the 25 MB limit" }, 413);
    if (!file.size) return c.json({ error: "The selected file is empty" }, 400);
    if (!/\.(xlsm|xlsx|csv|ged|gedcom)$/i.test(file.name))
      return c.json({ error: "Choose an .xlsm, .xlsx, .csv or .ged file" }, 400);
    // Strip control characters before storing a browser-supplied filename.
    const filename = file.name
      .split(/[\\/]/)
      .pop()!
      // eslint-disable-next-line no-control-regex -- Strip control characters from filenames.
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .slice(0, 255);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mode = z.enum(["replace", "update"]).parse(body.mode ?? "replace");
    if (mode === "update" && !/\.(csv|xlsx)$/i.test(filename))
      return c.json({ error: "Add/update supports CSV and XLSX files only." }, 400);
    const mapping =
      body.mapping === undefined
        ? undefined
        : z
            .array(z.string().max(50).nullable())
            .max(300)
            .parse(JSON.parse(z.string().parse(body.mapping)));
    if (mapping && mode !== "update")
      return c.json({ error: "Column mapping supports add/update only." }, 400);
    const expected = token(`preview:${mode}:${JSON.stringify(mapping ?? null)}`, filename, bytes);
    const preview = body.preview === "true";
    if (!preview && (body.confirm !== "true" || body.token !== expected))
      return c.json(
        {
          error:
            "Preview this file again before importing. The file or current family may have changed.",
        },
        409,
      );
    const current = allPersons();
    const data = /\.(ged|gedcom)$/i.test(filename)
      ? parseGedcom(bytes)
      : parseWorkbook(
          bytes,
          filename,
          mode === "update"
            ? { existingPids: new Set(current.map((p) => p.pid)), mapping }
            : undefined,
        );
    const plan = mode === "update" ? planImportUpdates(data, current) : null;
    if (preview) {
      const result: ImportPreview = {
        filename,
        format: data.format,
        mode,
        token: expected,
        report: plan?.report ?? data.report,
        currentPersons: current.length,
        sample: plan ? [] : data.people.slice(0, 8),
        updateAddedSample: plan?.addedSample,
        updateSample: plan?.samples,
      };
      return c.json(result);
    }
    const report = plan ? applyImportUpdates(plan, filename) : applyImport(data, filename);
    invalidate();
    return c.json({ ...report, undoToken: token("undo", String(report.historyId), "") });
  } catch (error) {
    // Parser diagnostics are safe to show; database failures are handled centrally.
    if (error instanceof Error && "code" in error) throw error;
    return c.json(
      { error: error instanceof Error ? error.message : "Could not read this file" },
      400,
    );
  }
});

transfers.post("/import/undo", async (c) => {
  const input = z
    .object({ historyId: z.number().int().positive(), token: z.string() })
    .parse(await c.req.json());
  const latest = latestHistoryEntry();
  if (
    latest?.id !== input.historyId ||
    !String(latest?.summary).startsWith("Import ") ||
    input.token !== token("undo", String(input.historyId), "")
  )
    return c.json(
      {
        error:
          "The family has changed since this import. Use History to review and restore an earlier state.",
      },
      409,
    );
  restoreBefore(input.historyId);
  invalidate();
  return c.json({ restored: true });
});

transfers.get("/export", (c) => {
  const parsed = z
    .enum(["xlsm", "xlsx", "csv", "gedcom", "ged"])
    .safeParse(c.req.query("format") ?? "xlsm");
  if (!parsed.success)
    return c.json({ error: "Choose xlsm, xlsx, csv or gedcom as the export format" }, 400);
  if (!allPersons().length)
    return c.json({ error: "Add or import people before exporting your family" }, 409);
  const format = parsed.data;
  const extension = format === "gedcom" ? "ged" : format;
  c.header(
    "Content-Disposition",
    `attachment; filename="family-tree-${new Date().toISOString().slice(0, 10)}.${extension}"`,
  );
  c.header("Cache-Control", "no-store");
  if (format === "csv") {
    c.header("Content-Type", "text/csv; charset=utf-8");
    return c.body(exportCsv());
  }
  if (format === "gedcom" || format === "ged") {
    c.header("Content-Type", "text/plain; charset=utf-8");
    return c.body(exportGedcom());
  }
  const data = format === "xlsx" ? exportXlsx() : exportXlsm();
  c.header(
    "Content-Type",
    format === "xlsx"
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "application/vnd.ms-excel.sheet.macroEnabled.12",
  );
  return c.body(new Uint8Array(data));
});
