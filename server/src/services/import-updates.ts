import type { ImportReport, ImportUpdates, ImportUpdateSample, Person } from "@ft/shared";
import { latestHistoryEntry, storeImportedUpdates } from "../db/transfers.ts";
import type { ParsedImport } from "../excel/dataset.ts";
import { parseDate } from "./dates.ts";
import { change } from "./history.ts";

const PARENTS = ["fatherPid", "motherPid"] as const;
const SAMPLE_LIMIT = 10;

function sampleValue(value: Person[keyof Person]): string {
  if (value === null) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const text = String(value);
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
}

/** Iterative strongly connected components: no recursion limit on deep imports. */
function ancestryComponents(people: ReadonlyMap<string, Person>): Map<string, string> {
  const parents = new Map<string, string[]>();
  const children = new Map<string, string[]>();
  for (const person of people.values()) {
    const links = PARENTS.flatMap((key) => {
      const parent = person[key];
      return parent && people.has(parent) ? [parent] : [];
    });
    parents.set(person.pid, links);
    for (const parent of links) {
      const list = children.get(parent);
      if (list) list.push(person.pid);
      else children.set(parent, [person.pid]);
    }
  }
  const visited = new Set<string>();
  const finished: string[] = [];
  for (const root of people.keys()) {
    if (visited.has(root)) continue;
    const stack: [pid: string, exit: boolean][] = [[root, false]];
    while (stack.length) {
      const [pid, exit] = stack.pop()!;
      if (exit) finished.push(pid);
      else if (!visited.has(pid)) {
        visited.add(pid);
        stack.push([pid, true]);
        for (const parent of parents.get(pid)!) stack.push([parent, false]);
      }
    }
  }
  const components = new Map<string, string>();
  for (const root of finished.reverse()) {
    if (components.has(root)) continue;
    const stack = [root];
    while (stack.length) {
      const pid = stack.pop()!;
      if (components.has(pid)) continue;
      components.set(pid, root);
      for (const child of children.get(pid) ?? []) stack.push(child);
    }
  }
  return components;
}

/** Plan against the combined family, allowing old untouched data-quality issues to remain. */
export function planImportUpdates(data: ParsedImport, current: Person[]) {
  const input = data.updateInput;
  if (!input) throw new Error("This file was not parsed in Add/update mode.");
  const combined = new Map(current.map((person) => [person.pid, person]));
  const added: Person[] = [];
  const changed: Person[] = [];
  const samples: ImportUpdateSample[] = [];
  const parentChanges: [pid: string, parent: string][] = [];
  const updates: ImportUpdates = {
    added: [],
    changed: [],
    unchanged: 0,
    conflicts: [...input.conflicts],
  };
  for (const incoming of data.people) {
    const { pid } = incoming;
    const before = combined.get(pid);
    const patch = input.patches.get(pid)!;
    const after = before ? { ...before, ...patch } : { ...incoming, spousePid: null };
    if (!before && !patch.name) updates.conflicts.push(`${pid}: a new person needs a name.`);
    if (after.dob && before?.dob !== after.dob && /^\d{4}(-\d{2})?(-\d{2})?$/.test(after.dob)) {
      if (!parseDate(after.dob)) updates.conflicts.push(`${pid}: DOB is not a valid date.`);
    }
    const links = PARENTS.flatMap((key) => {
      const parent = after[key];
      return parent && before?.[key] !== parent ? [parent] : [];
    });
    if (links.length && after.fatherPid === after.motherPid)
      updates.conflicts.push(`${pid}: father and mother cannot be the same person.`);
    for (const parent of links) parentChanges.push([pid, parent]);
    combined.set(pid, after);
    if (!before) {
      added.push(after);
      updates.added.push(pid);
      continue;
    }
    const fields = (Object.keys(patch) as (keyof Person)[]).filter(
      (key) => before[key] !== after[key],
    );
    if (fields.length) {
      changed.push(after);
      updates.changed.push({ pid, fields });
      if (samples.length < SAMPLE_LIMIT)
        samples.push({
          pid,
          name: sampleValue(before.name),
          changes: fields.map((field) => ({
            field,
            before: sampleValue(before[field]),
            after: sampleValue(after[field]),
          })),
        });
    } else updates.unchanged++;
  }
  if (parentChanges.length) {
    const components = ancestryComponents(combined);
    for (const [pid, parent] of parentChanges)
      if (pid !== parent && components.get(pid) === components.get(parent))
        updates.conflicts.push(
          `${pid}: parent link to "${parent}" would create an ancestry cycle.`,
        );
  }
  const report: ImportReport = { ...data.report, updates };
  const addedSample = added
    .slice(0, SAMPLE_LIMIT)
    .map(({ pid, name }) => ({ pid, name: sampleValue(name) }));
  return { report, updates, added, changed, addedSample, samples };
}

export function applyImportUpdates(
  plan: ReturnType<typeof planImportUpdates>,
  filename: string,
): ImportReport {
  if (plan.updates.conflicts.length)
    throw new Error("Resolve the preview conflicts before importing.");
  if (!plan.added.length && !plan.changed.length) throw new Error("This file contains no changes.");
  const start = Date.now();
  change(`Import updates from ${filename}`, () =>
    storeImportedUpdates(plan.added, plan.changed, plan.report.warnings),
  );
  return {
    ...plan.report,
    durationMs: plan.report.durationMs + Date.now() - start,
    historyId: latestHistoryEntry()!.id,
  };
}
