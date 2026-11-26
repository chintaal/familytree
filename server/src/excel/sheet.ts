import * as XLSX from "xlsx";
import { DATA_SHEET } from "../config.ts";
import { norm, parsePidRef, type Field } from "./columns.ts";

export function familySheetName(workbook: XLSX.WorkBook): string {
  if (workbook.SheetNames.includes(DATA_SHEET)) return DATA_SHEET;
  if (workbook.SheetNames.length === 1) return workbook.SheetNames[0];
  throw new Error(
    `Workbooks with multiple sheets need a "${DATA_SHEET}" sheet (found: ${workbook.SheetNames.join(", ")})`,
  );
}

/** V1.8 adds a trailing block of unused IDs to its specific worksheet layout. */
export function reservedRows(
  header: unknown[],
  columns: Partial<Record<Field, number>>,
  lastRow: number,
  cell: (r: number, c: number) => unknown,
): Set<number> {
  const reserved = new Set<number>();
  const labels = new Set(header.map((v) => norm(v).toLowerCase()));
  if (!["side 1", "side 1 updtd", "side 3"].every((label) => labels.has(label))) return reserved;
  const { pid } = columns;
  if (pid === undefined) return reserved;
  const details = Object.entries(columns).flatMap(([key, c]) => (key === "pid" ? [] : [c]));
  const referenced = new Set<string>();
  const links = [columns.fatherPid, columns.motherPid, columns.spousePid];
  for (let r = 1; r <= lastRow; r++) {
    if (!norm(cell(r, pid))) continue;
    for (const c of links) {
      const ref = c === undefined ? null : parsePidRef(cell(r, c));
      if (ref) referenced.add(ref);
    }
  }
  for (let r = lastRow; r > 0; r--) {
    const id = norm(cell(r, pid));
    if (!id) continue; // The workbook has footer calculations without Person IDs.
    if (details.some((c) => norm(cell(r, c)))) break;
    if (/^P\d{4,}$/.test(id) && !referenced.has(id)) reserved.add(r);
  }
  return reserved;
}
