import * as XLSX from "xlsx";
import type { ImportReport, Person } from "@ft/shared";
import { DATA_SHEET } from "../config.ts";
import {
  db,
  resetData,
  insertPerson,
  insertMarriage,
  saveTemplate,
  recordImport,
  setMeta,
} from "../db/db.ts";
import {
  HEADERS,
  norm,
  parseGender,
  parseNum,
  parsePidRef,
  parseYesNo,
} from "./columns.ts";

interface Parsed {
  person: Person;
  rawByLetter: Record<string, unknown>;
  intendedFather: string | null;
  intendedMother: string | null;
  intendedSpouse: string | null;
}

/** Import a workbook (raw bytes) into the SQLite twin. Replaces existing data. */
export function importWorkbook(bytes: Uint8Array, filename: string): ImportReport {
  const t0 = Date.now();
  const warnings: string[] = [];

  const wb = XLSX.read(bytes, { type: "array", bookVBA: true });
  const ws = wb.Sheets[DATA_SHEET];
  if (!ws) throw new Error(`Workbook has no "${DATA_SHEET}" sheet (found: ${wb.SheetNames.join(", ")})`);

  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null });
  if (rows.length < 2) throw new Error("Data sheet has no rows");

  const headerRow = rows[0] as unknown[];
  // logical field -> column index, resolved by header name (case-insensitive)
  const idx: Partial<Record<keyof typeof HEADERS, number>> = {};
  headerRow.forEach((h, i) => {
    const text = norm(h).toLowerCase();
    for (const key of Object.keys(HEADERS) as (keyof typeof HEADERS)[]) {
      if (text === HEADERS[key].toLowerCase() && idx[key] === undefined) idx[key] = i;
    }
  });
  if (idx.pid === undefined) throw new Error('Could not find a "Person ID" column in the Data sheet');

  const get = (arr: unknown[], key: keyof typeof HEADERS): unknown =>
    idx[key] === undefined ? null : arr[idx[key]!];

  const parsed: Parsed[] = [];
  let genderNormalized = 0;
  let parentsAsDna = 0;

  for (let r = 1; r < rows.length; r++) {
    const arr = rows[r] as unknown[];
    const pid = norm(get(arr, "pid"));
    if (!pid) continue; // skip blank/spacer rows

    const g = parseGender(get(arr, "gender"));
    if (g.normalized) genderNormalized++;

    const fatherRaw = get(arr, "fatherPid");
    const motherRaw = get(arr, "motherPid");
    const father = parsePidRef(fatherRaw);
    const mother = parsePidRef(motherRaw);
    if (norm(fatherRaw).toUpperCase() === "DNA" || norm(motherRaw).toUpperCase() === "DNA")
      parentsAsDna++;

    const person: Person = {
      pid,
      sortOrder: parseNum(get(arr, "sortOrder")),
      name: norm(get(arr, "name")) || pid,
      gender: g.gender,
      dob: norm(get(arr, "dob")) || null,
      fatherPid: null, // resolved in pass 2
      motherPid: null,
      spousePid: null,
      siblingNumber: parseNum(get(arr, "siblingNumber")),
      identity: parseYesNo(get(arr, "identity")),
      alive: parseYesNo(get(arr, "alive")),
      whoseSide: norm(get(arr, "whoseSide")) || null,
      place: norm(get(arr, "place")) || null,
      comment: norm(get(arr, "comment")) || null,
    };

    // keep the full original row keyed by column letter (lossless export fallback)
    const rawByLetter: Record<string, unknown> = {};
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] !== null && arr[i] !== undefined && arr[i] !== "")
        rawByLetter[XLSX.utils.encode_col(i)] = arr[i];
    }

    parsed.push({
      person,
      rawByLetter,
      intendedFather: father,
      intendedMother: mother,
      intendedSpouse: parsePidRef(get(arr, "spousePid")),
    });
  }

  // ---- write to DB ----
  const known = new Set(parsed.map((p) => p.person.pid));
  const seen = new Set<string>();
  const d = db();
  resetData();
  saveTemplate(filename, bytes);

  d.exec("PRAGMA foreign_keys = OFF; BEGIN");
  try {
    // pass 1: insert all persons (refs null)
    for (const p of parsed) {
      if (seen.has(p.person.pid)) {
        warnings.push(`Duplicate Person ID "${p.person.pid}" — keeping the first occurrence.`);
        continue;
      }
      seen.add(p.person.pid);
      insertPerson(p.person, JSON.stringify(p.rawByLetter));
    }

    // pass 2: resolve refs only when target exists; null + warn otherwise
    const upd = d.prepare(
      "UPDATE person SET father_pid=?, mother_pid=?, spouse_pid=? WHERE pid=?",
    );
    for (const p of parsed) {
      if (!seen.has(p.person.pid)) continue;
      const f = p.intendedFather && known.has(p.intendedFather) ? p.intendedFather : null;
      const m = p.intendedMother && known.has(p.intendedMother) ? p.intendedMother : null;
      const s = p.intendedSpouse && known.has(p.intendedSpouse) ? p.intendedSpouse : null;
      if (p.intendedFather && !f)
        warnings.push(`${p.person.pid}: father "${p.intendedFather}" not found — dropped.`);
      if (p.intendedMother && !m)
        warnings.push(`${p.person.pid}: mother "${p.intendedMother}" not found — dropped.`);
      if (p.intendedSpouse && !s)
        warnings.push(`${p.person.pid}: spouse "${p.intendedSpouse}" not found — dropped.`);
      upd.run(f, m, s, p.person.pid);
      if (s) insertMarriage(p.person.pid, s, true);
    }
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  } finally {
    d.exec("PRAGMA foreign_keys = ON");
  }

  const marriages = (d.prepare("SELECT COUNT(*) c FROM marriage").get() as { c: number }).c;
  setMeta("source_filename", filename);
  setMeta("imported_at", new Date().toISOString());
  recordImport(seen.size, warnings);

  return {
    persons: seen.size,
    marriages,
    warnings,
    genderNormalized,
    parentsAsDna,
    durationMs: Date.now() - t0,
  };
}
