import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { BACKUP_DIR } from "../config.ts";
import { db } from "./db.ts";
const validName = (name: string) => /^familytree-[\w-]+\.sqlite$/.test(name);
export function listBackups() {
  mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
  return readdirSync(BACKUP_DIR)
    .filter(validName)
    .flatMap((filename) => {
      const stat = statSync(resolve(BACKUP_DIR, filename));
      return stat.isFile() ? [{ filename, size: stat.size }] : [];
    })
    .sort((a, b) => b.filename.localeCompare(a.filename));
}
export function createBackup() {
  mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
  const filename = `familytree-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.sqlite`;
  const path = resolve(BACKUP_DIR, filename);
  db().prepare("VACUUM INTO ?").run(path);
  chmodSync(path, 0o600);
  return { filename, path };
}
export function readBackup(filename: string): Uint8Array | null {
  if (!validName(filename)) return null;
  try {
    return readFileSync(resolve(BACKUP_DIR, filename));
  } catch {
    return null;
  }
}
