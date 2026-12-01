import { gzipSync, gunzipSync } from "node:zlib";
import { db } from "../db/db.ts";

import { RECORD_TABLES, PHOTO_TABLES, SCHEMA_VERSION } from "./migrations.ts";

const TABLES = [
  "person",
  "marriage",
  "media",
  "attachment",
  "app_meta",
  "source_template",
  "import_run",
  "place_location",
  "genealogy_source",
  "citation",
  ...RECORD_TABLES,
  ...PHOTO_TABLES,
] as const;
export type Snapshot = Record<(typeof TABLES)[number], Record<string, unknown>[]>;
let serial = 0;

/** Savepoints make imports, edits and history atomic, including when nested. */
export function transaction<T>(fn: () => T): T {
  const name = `ft_${++serial}`;
  db().exec(`SAVEPOINT ${name}`);
  try {
    const result = fn();
    db().exec(`RELEASE ${name}`);
    return result;
  } catch (error) {
    db().exec(`ROLLBACK TO ${name}; RELEASE ${name}`);
    throw error;
  }
}

export function currentState(): Snapshot {
  return Object.fromEntries(
    TABLES.map((table) => [
      table,
      db()
        .prepare(`SELECT * FROM ${table}`)
        .all()
        .map((row) =>
          Object.fromEntries(
            Object.entries(row).map(([k, v]) => [
              k,
              v instanceof Uint8Array ? { base64: Buffer.from(v).toString("base64") } : v,
            ]),
          ),
        ),
    ]),
  ) as Snapshot;
}

function snapshot(): Uint8Array {
  return gzipSync(JSON.stringify({ version: SCHEMA_VERSION, data: currentState() }));
}

export function change<T>(summary: string, fn: () => T): T {
  return transaction(() => {
    const before = snapshot();
    const result = fn();
    db()
      .prepare("INSERT INTO change_history(at,summary,snapshot) VALUES(?,?,?)")
      .run(new Date().toISOString(), summary, before);
    db().exec(
      "DELETE FROM change_history WHERE id NOT IN (SELECT id FROM change_history ORDER BY id DESC LIMIT 25)",
    );
    return result;
  });
}

export function history() {
  return db().prepare("SELECT id, at, summary FROM change_history ORDER BY id DESC").all();
}

export function historyStateBefore(id: number): Snapshot {
  const row = db().prepare("SELECT snapshot FROM change_history WHERE id=?").get(id) as
    { snapshot: Uint8Array } | undefined;
  if (!row) throw new Error("History entry not found");
  const parsed = JSON.parse(gunzipSync(row.snapshot).toString());
  const version = parsed.version === undefined ? 1 : parsed.version;
  const data =
    parsed.version === undefined ? { ...parsed, genealogy_source: [], citation: [] } : parsed.data;
  if (
    !Number.isInteger(version) ||
    version < 1 ||
    version > SCHEMA_VERSION ||
    !data ||
    typeof data !== "object"
  )
    throw new Error("Unsupported or incomplete history snapshot");
  if (version < 3) for (const table of RECORD_TABLES) data[table] = [];
  if (version < 4) for (const table of PHOTO_TABLES) data[table] = [];
  if (!data || !TABLES.every((table) => Array.isArray(data[table])))
    throw new Error("Unsupported or incomplete history snapshot");
  return data;
}

export function restoreBefore(id: number): void {
  const data = historyStateBefore(id);
  change(`Restore state before change #${id}`, () => {
    // Defer checks until all persons and references have been restored.
    db().exec("PRAGMA defer_foreign_keys=ON");
    for (const table of [...TABLES].reverse()) db().exec(`DELETE FROM ${table}`);
    for (const table of TABLES) {
      for (const r of data[table]) {
        const cols = Object.keys(r);
        const vals = Object.values(r).map((v) =>
          v && typeof v === "object" && "base64" in v ? Buffer.from(String(v.base64), "base64") : v,
        );
        db()
          .prepare(
            `INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`,
          )
          .run(...(vals as (string | number | null | Uint8Array)[]));
      }
    }
    if (db().prepare("PRAGMA foreign_key_check").all().length)
      throw new Error("Restored data has invalid references");
  });
}
