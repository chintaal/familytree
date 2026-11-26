import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

const __dirname = dirname(fileURLToPath(import.meta.url));

// repo root = familytree/  (server/src -> ../../)
export const ROOT = resolve(__dirname, "..", "..");
const envFile = resolve(ROOT, ".env");
if (existsSync(envFile)) loadEnvFile(envFile);

export const DATA_DIR = resolve(ROOT, "data");
export const EXPORT_DIR = resolve(ROOT, "exports");
export const DB_PATH =
  process.env.FT_DB_PATH === ":memory:"
    ? ":memory:"
    : resolve(ROOT, process.env.FT_DB_PATH || "data/familytree.sqlite");

// Default source for the import CLI and the workbook fidelity test.
export const DEFAULT_XLSM = resolve(ROOT, "Family Details new format 2026 V1.6T.xlsm");

export const PORT = Number(process.env.PORT ?? 8787);
export const HOST = process.env.HOST ?? "127.0.0.1";
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const BACKUP_DIR = process.env.FT_BACKUP_DIR
  ? resolve(ROOT, process.env.FT_BACKUP_DIR)
  : resolve(DB_PATH === ":memory:" ? DATA_DIR : dirname(DB_PATH), "backups");
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535)
  throw new Error("PORT must be an integer from 0 to 65535");

// The sheet inside the workbook that holds the master person table.
export const DATA_SHEET = "Data";
