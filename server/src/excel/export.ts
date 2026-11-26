import * as XLSX from "xlsx";
import type { Person } from "@ft/shared";
import { DATA_SHEET } from "../config.ts";
import { allPersons, allMarriages, loadTemplate } from "../db/db.ts";
import { HEADERS, boolToYesNo, pidRefToCell, type Field } from "./columns.ts";
import { CSV_MARKER, CSV_VERSION, encodeCsv } from "./csv.ts";
import { updateTemplate } from "./template.ts";
import { writeGedcom } from "./gedcom.ts";

/** Additional unions travel with the canonical partner, avoiding duplicate records. */
function rowValues(): (p: Person) => Record<Field, unknown> {
  const marriages = new Map<string, unknown[]>();
  for (const m of allMarriages()) {
    if (!marriages.has(m.partnerA)) marriages.set(m.partnerA, []);
    marriages.get(m.partnerA)!.push({
      partnerPid: m.partnerB,
      isPrimary: m.isPrimary,
      date: m.date,
      place: m.place,
      status: m.status,
    });
  }
  return (p) => ({
    sortOrder: p.sortOrder,
    pid: p.pid,
    name: p.name,
    gender: p.gender,
    dob: p.dob,
    fatherPid: pidRefToCell(p.fatherPid),
    motherPid: pidRefToCell(p.motherPid),
    spousePid: p.spousePid,
    siblingNumber: p.siblingNumber,
    identity: boolToYesNo(p.identity),
    alive: boolToYesNo(p.alive),
    whoseSide: p.whoseSide,
    place: p.place,
    comment: p.comment,
    marriages: marriages.has(p.pid) ? JSON.stringify(marriages.get(p.pid)) : "",
  });
}
function flatWorkbook(): XLSX.WorkBook {
  const values = rowValues();
  const fields = Object.keys(HEADERS) as Field[];
  const rows = [
    fields.map((key) => HEADERS[key]),
    ...allPersons().map((p) => fields.map((key) => values(p)[key])),
  ];
  for (const row of rows)
    for (const v of row)
      if (typeof v === "string" && v.length > 32767)
        throw new Error(
          "A field exceeds Excel's 32,767-character cell limit; use GEDCOM for this family",
        );
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!autofilter"] = { ref: sheet["!ref"]! };
  sheet["!cols"] = fields.map((key) => ({ wch: key === "name" || key === "comment" ? 32 : 18 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, DATA_SHEET);
  return wb;
}

/** Preserve the imported package, or produce a clean workbook for CSV/GEDCOM/new families. */
export function exportXlsm(): Uint8Array {
  const template = loadTemplate();
  if (template) return updateTemplate(template.bytes, allPersons(), rowValues());
  const bytes = XLSX.write(flatWorkbook(), {
    type: "buffer",
    bookType: "xlsm",
    compression: true,
  }) as Uint8Array;
  return updateTemplate(bytes, allPersons(), rowValues());
}
export function exportXlsx(): Uint8Array {
  const bytes = XLSX.write(flatWorkbook(), {
    type: "buffer",
    bookType: "xlsx",
    compression: true,
  }) as Uint8Array;
  return updateTemplate(bytes, allPersons(), rowValues(), false);
}
export function exportCsv(): string {
  const values = rowValues();
  const fields = Object.keys(HEADERS) as Field[];
  return encodeCsv([
    [...fields.map((key) => HEADERS[key]), CSV_MARKER],
    ...allPersons().map((p) => [...fields.map((key) => values(p)[key]), CSV_VERSION]),
  ]);
}
export function exportGedcom(): string {
  return writeGedcom(allPersons(), allMarriages());
}
