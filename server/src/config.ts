import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// repo root = familytree/  (server/src -> ../../)
export const ROOT = resolve(__dirname, "..", "..");
export const DATA_DIR = resolve(ROOT, "data");
export const EXPORT_DIR = resolve(ROOT, "exports");
export const DB_PATH = process.env.FT_DB_PATH ?? resolve(DATA_DIR, "familytree.sqlite");

// The canonical workbook shipped with the repo (used as the export template).
export const DEFAULT_XLSM = resolve(ROOT, "Family Details new format 2026 V1.6T.xlsm");

export const PORT = Number(process.env.PORT ?? 8787);

// The sheet inside the workbook that holds the master person table.
export const DATA_SHEET = "Data";
