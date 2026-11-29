import { isDeepStrictEqual } from "node:util";
import type { RestorePersonDiff, RestorePreview } from "@ft/shared";
import { db } from "./db.ts";
import { currentState, historyStateBefore, change, type Snapshot } from "./history.ts";

// The whitelist excludes relationship and citation-bearing fields whose restoration
// would require replaying dependent records as well as person columns.
const editable = new Map([
  ["name", "Name"],
  ["comment", "Comment"],
  ["whose_side", "Branch"],
  ["alive", "Living status"],
  ["identity", "Identity confirmation"],
  ["gender", "Gender"],
  ["sort_order", "Sort order"],
  ["sibling_number", "Sibling number"],
]);
type Row = Record<string, unknown>;
const personLabels = new Map([
  ...editable,
  ["dob", "Birth date"],
  ["place", "Place"],
  ["father_pid", "Father"],
  ["mother_pid", "Mother"],
  ["spouse_pid", "Primary partner"],
]);
function display(key: string, value: unknown) {
  if (value == null) return "Unrecorded";
  if (key === "alive") return value ? "Living" : "Deceased";
  if (key === "identity") return value ? "Yes" : "No";
  return String(value);
}

function samplePeople(current: Row[], previous: Row[]): RestorePersonDiff[] {
  const byPid = new Map(previous.map((row) => [row.pid, row]));
  const result: RestorePersonDiff[] = [];
  function append(live?: Row, restored?: Row) {
    const person = restored ?? live!;
    const action = live && restored ? "Change" : live ? "Remove" : "Add";
    const fields =
      live && restored
        ? Array.from(personLabels).flatMap(([key, label]) =>
            live[key] === restored[key]
              ? []
              : [
                  {
                    label,
                    current: display(key, live[key]),
                    restored: display(key, restored[key]),
                  },
                ],
          )
        : [];
    result.push({ pid: String(person.pid), name: String(person.name), action, fields });
  }
  for (const live of current) {
    const restored = byPid.get(live.pid);
    if (!isDeepStrictEqual(live, restored)) append(live, restored);
    if (result.length === 25) return result;
    byPid.delete(live.pid);
  }
  for (const row of byPid.values()) {
    append(undefined, row);
    if (result.length === 25) break;
  }
  return result;
}

function indexRows(rows: Row[], keys: string[]): Map<string, Row> {
  return new Map(rows.map((row) => [JSON.stringify(keys.map((key) => row[key])), row]));
}

function identityColumns(table: string) {
  if (table === "person") return ["pid"];
  return db()
    .prepare("SELECT name FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk")
    .all(table)
    .map((row) => String(row.name));
}

function diffTables(from: Snapshot, to: Snapshot) {
  const result: RestorePreview["tables"] = [];
  for (const table of Object.keys(from) as (keyof Snapshot)[]) {
    const keys = identityColumns(table);
    const left = indexRows(from[table], keys);
    const right = indexRows(to[table], keys);
    let add = 0,
      remove = 0,
      changed = 0;
    for (const [key, row] of right) {
      if (!left.has(key)) add++;
      else if (!isDeepStrictEqual(row, left.get(key))) changed++;
    }
    for (const key of left.keys()) if (!right.has(key)) remove++;
    if (add || remove || changed) result.push({ table, add, remove, change: changed });
  }
  return result;
}

function planPersonUndo(id: number, before: Snapshot, now: Snapshot) {
  const reject = (reason: string) => ({ candidate: null, reason });
  const entry = db().prepare("SELECT summary FROM change_history WHERE id=?").get(id);
  if (!String(entry?.summary).startsWith("Edit "))
    return reject("Selective recovery supports individual profile edits.");
  const later = db()
    .prepare("SELECT id, summary FROM change_history WHERE id>? ORDER BY id")
    .all(id);
  if (
    later.some((row) => /^(Import |Restore state before |Merge |Delete )/.test(String(row.summary)))
  )
    return reject("A later import, restore, merge or deletion makes identity uncertain.");
  const after = later.length ? historyStateBefore(Number(later[0].id)) : now;
  const changes = diffTables(before, after);
  if (
    changes.length !== 1 ||
    changes[0].table !== "person" ||
    changes[0].change !== 1 ||
    changes[0].add ||
    changes[0].remove
  )
    return reject("This change also affects linked records or multiple people.");
  const afterPeople = new Map(after.person.map((row) => [row.pid, row]));
  const prior = before.person.find((row) => !isDeepStrictEqual(row, afterPeople.get(row.pid)))!;
  const post = afterPeople.get(prior.pid)!;
  const live = now.person.find((row) => row.pid === prior.pid);
  const keys = Object.keys(prior).filter((key) => !isDeepStrictEqual(prior[key], post[key]));
  if (keys.some((key) => !editable.has(key)))
    return reject("This edit includes a relationship, cited fact or internal field.");
  if (!live || live.id !== prior.id || keys.some((key) => !isDeepStrictEqual(live[key], post[key])))
    return reject("This person or an affected field has changed since that edit.");
  return { candidate: { pid: String(prior.pid), keys, prior, post }, reason: "" };
}

export function recoveryPlan(id: number) {
  const before = historyStateBefore(id);
  const now = currentState();
  const { candidate, reason } = planPersonUndo(id, before, now);
  return {
    tables: diffTables(now, before),
    people: samplePeople(now.person, before.person),
    personReason: reason,
    personUndo: candidate
      ? {
          pid: candidate.pid,
          fields: candidate.keys.map((key) => ({
            label: editable.get(key)!,
            current: display(key, candidate.post[key]),
            previous: display(key, candidate.prior[key]),
          })),
        }
      : null,
  };
}

export function undoPersonEdit(id: number) {
  const { candidate, reason } = planPersonUndo(id, historyStateBefore(id), currentState());
  if (!candidate) throw new Error(reason);
  const { keys, prior, pid } = candidate;
  change(`Recover profile edit #${id} for ${pid}`, () => {
    // Column identifiers below are strictly drawn from the editable whitelist above.
    db()
      .prepare(`UPDATE person SET ${keys.map((key) => `${key}=?`).join(",")} WHERE pid=?`)
      .run(...keys.map((key) => prior[key] as string | number | null), pid);
  });
}
