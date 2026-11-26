import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** A single app process owns the database; stale crash locks can be reclaimed. */
export function acquireDatabaseLock(path: string): () => void {
  if (path === ":memory:") return () => {};
  const lock = `${path}.lock`;
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, "utf8"));
    let active = false;
    if (Number.isInteger(pid) && pid > 0) {
      try {
        process.kill(pid, 0);
        active = true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") active = true;
      }
    }
    if (active)
      throw new Error(
        `Database is in use by process ${pid}. Stop the app before starting another server or restoring a backup.`,
      );
    unlinkSync(lock);
  }
  writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  return () => {
    if (existsSync(lock) && readFileSync(lock, "utf8") === String(process.pid)) unlinkSync(lock);
  };
}
