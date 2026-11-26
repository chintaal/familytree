import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, chmodSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { BACKUP_DIR, DB_PATH, ROOT } from "../src/config.ts";
import { acquireDatabaseLock } from "../src/services/lock.ts";
import { migrate, validateBackup } from "../src/db/migrations.ts";

const argument = process.argv[2];
if (!argument)
  throw new Error("Usage: pnpm restore /absolute/path/to/backup.sqlite (stop the app first)");
if (DB_PATH === ":memory:") throw new Error("Cannot restore to an in-memory database");
const source = resolve(ROOT, argument);
if (source === DB_PATH) throw new Error("Choose a backup distinct from the active database");
const release = acquireDatabaseLock(DB_PATH);
const staged = `${DB_PATH}.restore-${process.pid}`;
try {
  // Copy first, so validation and installation see exactly the same bytes.
  copyFileSync(source, staged);
  chmodSync(staged, 0o600);
  const candidate = new DatabaseSync(staged);
  try {
    validateBackup(candidate);
    // The staged backup must be standalone when renamed, including after a migration.
    candidate.exec("PRAGMA journal_mode = DELETE");
    migrate(candidate);
    validateBackup(candidate);
  } finally {
    candidate.close();
  }
  if (existsSync(DB_PATH)) {
    mkdirSync(BACKUP_DIR, { recursive: true });
    const beforeRestore = resolve(BACKUP_DIR, `familytree-before-restore-${Date.now()}.sqlite`);
    const current = new DatabaseSync(DB_PATH);
    try {
      current.prepare("VACUUM INTO ?").run(beforeRestore);
      chmodSync(beforeRestore, 0o600);
    } finally {
      current.close();
    }
  }
  mkdirSync(dirname(DB_PATH), { recursive: true });
  // The ownership lock prevents a live app from writing an old WAL after replacement.
  rmSync(`${DB_PATH}-wal`, { force: true });
  rmSync(`${DB_PATH}-shm`, { force: true });
  renameSync(staged, DB_PATH);
  console.log(`Restored ${source} → ${DB_PATH}. Start the app to open this family.`);
} finally {
  for (const suffix of ["", "-wal", "-shm", "-journal"])
    rmSync(`${staged}${suffix}`, { force: true });
  release();
}
