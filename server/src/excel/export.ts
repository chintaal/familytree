import * as XLSX from "xlsx";
import { readFileSync } from "node:fs";
import type { Person } from "@ft/shared";
import { DATA_SHEET, DEFAULT_XLSM } from "../config.ts";
import { allPersons, loadTemplate } from "../db/db.ts";
import { HEADERS, norm, boolToYesNo, pidRefToCell } from "./columns.ts";

function templateBytes(): Uint8Array {
  const t = loadTemplate();
  if (t) return t.bytes;
  // fall back to the workbook shipped in the repo
  return readFileSync(DEFAULT_XLSM);
}

function setCell(ws: XLSX.WorkSheet, r: number, c: number, value: string | number | null): void {
  const addr = XLSX.utils.encode_cell({ r, c });
  if (value === null || value === "") {
    delete ws[addr];
  } else if (typeof value === "number") {
    ws[addr] = { t: "n", v: value };
  } else {
    ws[addr] = { t: "s", v: value };
  }
}

/**
 * Export a faithful .xlsm: load the original template (macros + all sheets + Data-sheet
 * formulas intact), then overwrite ONLY the modeled source columns, matched by Person ID.
 * Excel recalculates the derived columns / Statistics / Ancestors / TopDown sheets on open.
 */
export function exportXlsm(): Uint8Array {
  const wb = XLSX.read(templateBytes(), { type: "array", bookVBA: true, cellStyles: true });
  const ws = wb.Sheets[DATA_SHEET];
  if (!ws) throw new Error(`Template has no "${DATA_SHEET}" sheet`);
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");

  // resolve source field -> column index from the header row
  const fieldIdx: Partial<Record<keyof typeof HEADERS, number>> = {};
  for (let c = range.s.c; c <= range.e.c; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: 0, c })];
    const text = norm(cell?.v).toLowerCase();
    for (const key of Object.keys(HEADERS) as (keyof typeof HEADERS)[]) {
      if (text === HEADERS[key].toLowerCase() && fieldIdx[key] === undefined) fieldIdx[key] = c;
    }
  }
  if (fieldIdx.pid === undefined) throw new Error("Template Data sheet has no Person ID column");

  const writeRow = (r: number, p: Person): void => {
    const put = (key: keyof typeof HEADERS, value: string | number | null) => {
      if (fieldIdx[key] !== undefined) setCell(ws, r, fieldIdx[key]!, value);
    };
    put("sortOrder", p.sortOrder);
    put("pid", p.pid);
    put("name", p.name);
    put("gender", p.gender === "U" ? null : p.gender);
    put("dob", p.dob);
    put("fatherPid", pidRefToCell(p.fatherPid)); // null -> "DNA" (root sentinel)
    put("motherPid", pidRefToCell(p.motherPid));
    put("spousePid", p.spousePid ?? null); // no-spouse stays blank (not DNA)
    put("siblingNumber", p.siblingNumber);
    put("identity", boolToYesNo(p.identity));
    put("alive", boolToYesNo(p.alive));
    put("whoseSide", p.whoseSide);
    put("place", p.place);
    put("comment", p.comment);
  };

  const byPid = new Map(allPersons().map((p) => [p.pid, p]));
  const written = new Set<string>();

  // overwrite existing template rows in place (preserves order + derived formulas)
  for (let r = 1; r <= range.e.r; r++) {
    const cell = ws[XLSX.utils.encode_cell({ r, c: fieldIdx.pid! })];
    const pid = norm(cell?.v);
    if (!pid) continue;
    const p = byPid.get(pid);
    if (!p) {
      // person deleted in the app — blank the row's source cells + clear its PID
      for (const key of Object.keys(HEADERS) as (keyof typeof HEADERS)[])
        if (fieldIdx[key] !== undefined) setCell(ws, r, fieldIdx[key]!, null);
      continue;
    }
    writeRow(r, p);
    written.add(pid);
  }

  // append people added in the app that weren't in the template
  let appendRow = range.e.r + 1;
  for (const p of byPid.values()) {
    if (written.has(p.pid)) continue;
    writeRow(appendRow, p);
    appendRow++;
  }

  // grow the sheet range if we appended rows
  range.e.r = Math.max(range.e.r, appendRow - 1);
  ws["!ref"] = XLSX.utils.encode_range(range);

  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsm", bookVBA: true, compression: true });
  return out as Uint8Array;
}

export function exportXlsx(): Uint8Array {
  // values-only flat table (no macros) for portability
  const rows = allPersons().map((p) => ({
    [HEADERS.sortOrder]: p.sortOrder,
    [HEADERS.pid]: p.pid,
    [HEADERS.name]: p.name,
    [HEADERS.gender]: p.gender === "U" ? "" : p.gender,
    [HEADERS.dob]: p.dob ?? "",
    [HEADERS.fatherPid]: pidRefToCell(p.fatherPid),
    [HEADERS.motherPid]: pidRefToCell(p.motherPid),
    [HEADERS.spousePid]: p.spousePid ?? "",
    [HEADERS.siblingNumber]: p.siblingNumber,
    [HEADERS.identity]: boolToYesNo(p.identity),
    [HEADERS.alive]: boolToYesNo(p.alive),
    [HEADERS.whoseSide]: p.whoseSide ?? "",
    [HEADERS.place]: p.place ?? "",
    [HEADERS.comment]: p.comment ?? "",
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, DATA_SHEET);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx", compression: true }) as Uint8Array;
}

export function exportCsv(): string {
  const header = [
    "PID", "Name", "Gender", "DOB", "FatherPID", "MotherPID", "SpousePID",
    "SiblingNumber", "Identity", "Alive", "Side", "Place", "Comment",
  ];
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.join(",")];
  for (const p of allPersons()) {
    lines.push(
      [p.pid, p.name, p.gender, p.dob, p.fatherPid, p.motherPid, p.spousePid,
        p.siblingNumber, p.identity, p.alive, p.whoseSide, p.place, p.comment]
        .map(esc)
        .join(","),
    );
  }
  return lines.join("\n");
}

// ---------------- GEDCOM 5.5.1 ----------------

export function exportGedcom(): string {
  const people = allPersons();
  const byPid = new Map(people.map((p) => [p.pid, p]));
  const L: string[] = [];
  L.push("0 HEAD", "1 SOUR FamilyTreeApp", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8");

  // build families keyed by couple (father,mother) and by marriage
  const famKey = (a: string | null, b: string | null) => `${a ?? ""}|${b ?? ""}`;
  interface Fam { husband: string | null; wife: string | null; children: string[] }
  const fams = new Map<string, Fam>();
  const ensureFam = (father: string | null, mother: string | null): string => {
    // normalize husband=male, wife=female where known
    let husband = father;
    let wife = mother;
    const key = famKey(husband, wife);
    if (!fams.has(key)) fams.set(key, { husband, wife, children: [] });
    return key;
  };

  for (const p of people) {
    if (p.fatherPid || p.motherPid) {
      const key = ensureFam(p.fatherPid ?? null, p.motherPid ?? null);
      fams.get(key)!.children.push(p.pid);
    }
  }
  // include childless marriages
  for (const p of people) {
    if (p.spousePid && byPid.has(p.spousePid)) {
      const male = p.gender === "M";
      const father = male ? p.pid : p.spousePid;
      const mother = male ? p.spousePid : p.pid;
      ensureFam(father, mother);
    }
  }

  const famIds = new Map<string, string>();
  let fi = 1;
  for (const key of fams.keys()) famIds.set(key, `F${fi++}`);

  // individuals
  for (const p of people) {
    L.push(`0 @${p.pid}@ INDI`);
    L.push(`1 NAME ${p.name}`);
    if (p.gender === "M" || p.gender === "F") L.push(`1 SEX ${p.gender}`);
    if (p.dob) L.push("1 BIRT", `2 DATE ${p.dob}`);
    if (p.alive === false) L.push("1 DEAT Y");
    if (p.place) L.push("1 RESI", `2 PLAC ${p.place}`);
    if (p.comment) L.push(`1 NOTE ${p.comment.replace(/\n/g, " ")}`);
    // FAMC (child in) and FAMS (spouse in)
    for (const [key, fam] of fams) {
      if (fam.children.includes(p.pid)) L.push(`1 FAMC @${famIds.get(key)}@`);
      if (fam.husband === p.pid || fam.wife === p.pid) L.push(`1 FAMS @${famIds.get(key)}@`);
    }
  }

  // families
  for (const [key, fam] of fams) {
    L.push(`0 @${famIds.get(key)}@ FAM`);
    if (fam.husband) L.push(`1 HUSB @${fam.husband}@`);
    if (fam.wife) L.push(`1 WIFE @${fam.wife}@`);
    for (const c of fam.children) L.push(`1 CHIL @${c}@`);
  }

  L.push("0 TRLR");
  return L.join("\n");
}
