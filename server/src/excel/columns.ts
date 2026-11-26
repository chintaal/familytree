// Single source of truth for mapping the Excel `Data` sheet <-> the model.
// The workbook's master table lives on the `Data` sheet; row 1 is headers.
// We map by HEADER NAME (not column position) so the import is robust to reordering.

import type { Gender } from "@ft/shared";

/** Canonical header text for each modeled (source-of-truth) field. */
export const HEADERS = {
  sortOrder: "Sort order",
  pid: "Person ID",
  name: "Name",
  gender: "Gender",
  dob: "DOB",
  fatherPid: "Fathers PID",
  motherPid: "Mother PID",
  spousePid: "Spouse PID",
  siblingNumber: "Sibling Number",
  identity: "Identity",
  alive: "Alive",
  whoseSide: "Whose side",
  place: "Place",
  comment: "Comment",
  marriages: "Marriages",
} as const;

export type Field = keyof typeof HEADERS;
const ALIASES: Partial<Record<Field, string[]>> = {
  pid: ["PID"],
  fatherPid: ["FatherPID", "Father PID", "Father's PID"],
  motherPid: ["MotherPID", "Mothers PID", "Mother's PID"],
  spousePid: ["SpousePID"],
  siblingNumber: ["SiblingNumber"],
  whoseSide: ["Side", "WhoseSide"],
  sortOrder: ["SortOrder"],
};
export function resolveHeaders(row: unknown[]): Partial<Record<Field, number>> {
  const result: Partial<Record<Field, number>> = {};
  // Prefer canonical headers: the original workbook has a separate derived 'Side' column.
  for (const key of Object.keys(HEADERS) as Field[]) {
    const matches = row.flatMap((value, i) =>
      norm(value).toLowerCase() === HEADERS[key].toLowerCase() ? [i] : [],
    );
    if (matches.length > 1)
      throw new Error(`Duplicate "${HEADERS[key]}" column; each source header must be unique`);
    if (matches.length) result[key] = matches[0];
    else {
      const aliases = ALIASES[key]?.map((s) => s.toLowerCase()) ?? [];
      const found = row.flatMap((value, i) =>
        aliases.includes(norm(value).toLowerCase()) ? [i] : [],
      );
      if (found.length > 1) throw new Error(`Multiple columns map to "${HEADERS[key]}"`);
      if (found.length) result[key] = found[0];
    }
  }
  return result;
}

/** Headers of columns Excel DERIVES (we recompute these on export). */
export const DERIVED_HEADERS = {
  kidsHashLeft: "Kids#", // col C (count, appears twice in the sheet)
  fatherName: "Father name",
  motherName: "Mother name",
  spouseName: "Spouse",
  grandFsF: "Granfa(F'sF)",
  grandFsM: "Granfa(F'sM)",
  grandMsM: "GranMa(M'sM)",
  grandMsF: "GranMa(M'sF)",
  side: "Side",
  side1: "Side 1",
  siblingDerived: "Sibling",
  kidsCount: "Kids count",
  kidsHashRight: "Kids#",
  gkidsHash: "Gkids#",
  ggkidsHash: "GGKids#",
} as const;

/** Sentinels the workbook uses for "no value". */
const NULLISH = new Set(["", "DNA", "#N/A", "N/A", "NA", "NONE", "#REF!", "#VALUE!"]);

export function norm(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

/** Parent/spouse reference -> a clean PID or null (DNA/#N/A/blank -> null). */
export function parsePidRef(v: unknown): string | null {
  const s = norm(v).toUpperCase();
  if (NULLISH.has(s)) return null;
  return norm(v);
}

export function parseGender(v: unknown): { gender: Gender; normalized: boolean } {
  const s = norm(v).toUpperCase();
  if (s === "M" || s === "MALE") return { gender: "M", normalized: String(v).trim() !== "M" };
  if (s === "F" || s === "FEMALE") return { gender: "F", normalized: String(v).trim() !== "F" };
  return { gender: "U", normalized: s !== "" && s !== "U" };
}

export function parseYesNo(v: unknown): boolean | null {
  const s = norm(v).toLowerCase();
  if (s === "yes" || s === "y" || s === "true" || s === "1") return true;
  if (s === "no" || s === "n" || s === "false" || s === "0") return false;
  return null;
}

export function parseNum(v: unknown): number | null {
  const s = norm(v);
  if (s === "" || NULLISH.has(s.toUpperCase())) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Reverse helpers for export. */
export function boolToYesNo(b: boolean | null): string {
  return b === null ? "" : b ? "Yes" : "No";
}

/** Roots (no parent in tree) are written back using the workbook's "DNA" sentinel. */
export function pidRefToCell(pid: string | null): string {
  return pid === null ? "DNA" : pid;
}
