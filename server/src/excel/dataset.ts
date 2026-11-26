import type { ImportReport, Marriage, Person, TransferFormat } from "@ft/shared";
import { latestHistoryEntry, storeImportedFamily } from "../db/transfers.ts";
import { change } from "../services/history.ts";

export type TransferMarriage = Omit<Marriage, "id">;
export interface ParsedImport {
  people: Person[];
  marriages: TransferMarriage[];
  report: ImportReport;
  format: TransferFormat;
  template?: Uint8Array;
  raw?: Map<string, string>;
  updateInput?: { patches: Map<string, Partial<Person>>; conflicts: string[] };
}

/** Report legacy relationship problems without silently changing valid source links. */
export function relationshipWarnings(people: Person[], warnings: string[]): void {
  const byPid = new Map(people.map((p) => [p.pid, p]));
  const done = new Set<string>();
  for (const p of people) {
    if (p.fatherPid && p.fatherPid === p.motherPid)
      warnings.push(`${p.pid}: father and mother refer to the same person.`);
    if (done.has(p.pid)) continue;
    const visiting = new Set<string>();
    const stack: [string, boolean][] = [[p.pid, false]];
    while (stack.length) {
      const [pid, exit] = stack.pop()!;
      if (exit) {
        visiting.delete(pid);
        done.add(pid);
        continue;
      }
      if (visiting.has(pid)) {
        warnings.push(`${pid}: ancestry cycle found; review parent links in Data Quality.`);
        continue;
      }
      if (done.has(pid)) continue;
      visiting.add(pid);
      stack.push([pid, true]);
      const person = byPid.get(pid);
      for (const parent of [person?.motherPid, person?.fatherPid])
        if (parent) stack.push([parent, false]);
    }
  }
}

/** One atomic, undoable replacement for every file format, including CLI imports. */
export function applyImport(data: ParsedImport, filename: string): ImportReport {
  const start = Date.now();
  change(`Import ${filename}`, () => storeImportedFamily(data, filename));
  const historyId = latestHistoryEntry()!.id;
  return { ...data.report, durationMs: data.report.durationMs + Date.now() - start, historyId };
}
