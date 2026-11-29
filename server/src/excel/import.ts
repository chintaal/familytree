import * as XLSX from "xlsx";
import { z } from "zod";
import type { ImportColumns, ImportReport, ImportTarget, Person } from "@ft/shared";
import { MAX_UPLOAD_BYTES } from "../config.ts";
import {
  HEADERS,
  norm,
  parseGender,
  parseNum,
  parsePidRef,
  parseYesNo,
  resolveHeaders,
  type Field,
} from "./columns.ts";
import { openArchive } from "./archive.ts";
import { dataSheetPath, workbookStrings } from "./xml.ts";
import { familySheetName, reservedRows } from "./sheet.ts";
import { CSV_MARKER, CSV_VERSION, parseCsv } from "./csv.ts";
import {
  applyImport,
  relationshipWarnings,
  type ParsedImport,
  type TransferMarriage,
} from "./dataset.ts";

const marriageInput = z
  .array(
    z.object({
      partnerPid: z.string().min(1).max(100),
      isPrimary: z.boolean(),
      date: z.string().max(100).nullable(),
      place: z.string().max(500).nullable(),
      status: z.string().max(500).nullable(),
    }),
  )
  .max(1000);

export function dateValue(value: unknown, date1904 = false, isDate = true): string | null {
  if (typeof value === "number" && isDate) {
    const d = XLSX.SSF.parse_date_code(value, { date1904 });
    if (d && d.y > 0 && d.m > 0 && d.d > 0 && !(d.y === 1900 && d.m === 2 && d.d === 29))
      return `${String(d.y).padStart(4, "0")}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  return norm(value) || null;
}

function readFamilyTable(bytes: Uint8Array, filename: string) {
  if (!bytes.length) throw new Error("The selected file is empty");
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error("File exceeds the 25 MB limit");
  const csv = /\.csv$/i.test(filename);
  if (!csv && !/\.(xlsx|xlsm)$/i.test(filename))
    throw new Error("Choose an .xlsm, .xlsx, .csv or .ged file");
  let wb: XLSX.WorkBook | undefined, ws: XLSX.WorkSheet | undefined;
  let rows: unknown[][];
  if (csv) rows = parseCsv(bytes);
  else {
    const archive = openArchive(bytes);
    wb = XLSX.read(bytes, { type: "array", bookVBA: true, cellNF: true });
    const name = familySheetName(wb);
    ws = wb.Sheets[name];
    const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
    if (range.e.r > 50000 || range.e.c >= 300)
      throw new Error("Data sheet exceeds 50,000 rows or 300 columns");
    // Read cell values directly: sheet_to_json can convert numeric dates using
    // the wrong calendar and normalize source strings before we can preserve them.
    const strings = workbookStrings(archive, dataSheetPath(archive, name));
    rows = Array.from({ length: range.e.r + 1 }, (_, r) =>
      Array.from({ length: range.e.c + 1 }, (_, c) => {
        const address = XLSX.utils.encode_cell({ r, c });
        const cell = ws![address];
        return strings.get(address) ?? (cell?.t === "e" ? null : cell?.v) ?? null;
      }),
    );
  }
  if (rows.length < 2) throw new Error("Family table has no rows");
  return { csv, wb, ws, rows };
}

const targets = (Object.keys(HEADERS) as Field[]).filter(
  (key): key is ImportTarget => key !== "marriages" && key !== "spousePid",
);

export function inspectImportColumns(bytes: Uint8Array, filename: string): ImportColumns {
  const { rows } = readFamilyTable(bytes, filename);
  // Apply canonical-before-alias priority across the full row. Ambiguous headers
  // remain unassigned so the editor can choose the intended column explicitly.
  let suggested: Partial<Record<Field, number>> = {};
  try {
    suggested = resolveHeaders(rows[0]);
  } catch {
    /* explicit review can resolve ambiguity */
  }
  return {
    columns: rows[0].map((label, index) => ({
      label: norm(label) || `Column ${index + 1}`,
      suggested: targets.find((key) => suggested[key] === index) ?? null,
    })),
    targets: targets.map((key) => ({ key, label: HEADERS[key] })),
  };
}

/** Parsing is side-effect free; preview and commit use the same mapped column indices. */
export function parseWorkbook(
  bytes: Uint8Array,
  filename: string,
  update?: { existingPids: ReadonlySet<string>; mapping?: (string | null)[] },
): ParsedImport {
  const start = Date.now();
  const { csv, wb, ws, rows } = readFamilyTable(bytes, filename);
  const mapping = update?.mapping;
  const idx: Partial<Record<Field, number>> = mapping ? {} : resolveHeaders(rows[0]);
  if (mapping) {
    if (mapping.length !== rows[0].length)
      throw new Error("Map each source column or choose Skip.");
    for (const [index, key] of mapping.entries()) {
      if (key === null) continue;
      if (!targets.includes(key as ImportTarget) || rows[0][index] === CSV_MARKER)
        throw new Error("Choose a supported person field for each data column.");
      const field = key as ImportTarget;
      if (idx[field] !== undefined) throw new Error(`Multiple columns map to ${HEADERS[field]}.`);
      idx[field] = index;
    }
  }
  if (idx.name === undefined) throw new Error('Could not find a "Name" column in the family table');
  if (idx.pid === undefined)
    throw new Error('Could not find a "Person ID" column in the family table');
  const reserved = csv
    ? new Set<number>()
    : reservedRows(rows[0], idx, rows.length - 1, (r, c) => rows[r][c]);
  const warnings: string[] = [];
  const updateInput: ParsedImport["updateInput"] = update
    ? { patches: new Map(), conflicts: [] }
    : undefined;
  const conflict = (message: string) => (updateInput?.conflicts ?? warnings).push(message);
  let hasPartnerData = false;
  if (reserved.size)
    warnings.push(`${reserved.size} unused Person IDs at the end of the worksheet were skipped.`);
  const get = (row: unknown[], key: Field) => (idx[key] === undefined ? null : row[idx[key]!]);
  const people: Person[] = [],
    known = new Set<string>();
  const raw = new Map<string, string>();
  const explicitMarriages = new Map<string, TransferMarriage>();
  let genderNormalized = 0,
    parentsAsDna = 0,
    skippedRows = reserved.size;
  const markerColumn = rows[0].indexOf(CSV_MARKER);
  for (let r = 1; r < rows.length; r++) {
    if (reserved.has(r)) continue;
    let arr = rows[r];
    if (csv && markerColumn >= 0 && arr[markerColumn] === CSV_VERSION)
      arr = arr.map((value) =>
        typeof value === "string" && value.startsWith("'") ? value.slice(1) : value,
      );
    const pid = norm(get(arr, "pid"));
    if (!pid) {
      if (norm(get(arr, "name"))) {
        conflict(`Row ${r + 1}: missing Person ID — row skipped.`);
        skippedRows++;
      }
      continue;
    }
    if (pid.length > 100 || !/^[A-Za-z0-9_-]+$/.test(pid))
      throw new Error(
        `Invalid Person ID "${pid}" at row ${r + 1}; use up to 100 letters, numbers, underscores or hyphens`,
      );
    if (known.has(pid)) {
      conflict(
        update
          ? `Duplicate Person ID "${pid}" at row ${r + 1}; keep only one row for this ID.`
          : `Duplicate Person ID "${pid}" at row ${r + 1} — keeping the first occurrence.`,
      );
      skippedRows++;
      continue;
    }
    known.add(pid);
    const g = parseGender(get(arr, "gender"));
    if (g.normalized) genderNormalized++;
    if (
      g.gender === "U" &&
      norm(get(arr, "gender")) &&
      !/^(U|UNKNOWN)$/i.test(norm(get(arr, "gender")))
    )
      conflict(`${pid}: unrecognized gender${update ? "." : " — set to unknown."}`);
    for (const key of ["identity", "alive"] as const)
      if (norm(get(arr, key)) && parseYesNo(get(arr, key)) === null)
        conflict(`${pid}: unrecognized ${HEADERS[key]}${update ? "." : " — set to unknown."}`);
    for (const key of ["sortOrder", "siblingNumber"] as const)
      if (norm(get(arr, key)) && parseNum(get(arr, key)) === null)
        conflict(`${pid}: invalid ${HEADERS[key]}${update ? "." : " — left blank."}`);
    const father = get(arr, "fatherPid"),
      mother = get(arr, "motherPid");
    if ([father, mother].some((v) => norm(v).toUpperCase() === "DNA")) parentsAsDna++;
    const dobCell =
      ws && idx.dob !== undefined ? ws[XLSX.utils.encode_cell({ r, c: idx.dob })] : undefined;
    const dobRaw = get(arr, "dob");
    const person: Person = {
      pid,
      sortOrder: parseNum(get(arr, "sortOrder")),
      name: norm(get(arr, "name")) || pid,
      gender: g.gender,
      dob: dateValue(
        dobRaw,
        !!wb?.Workbook?.WBProps?.date1904,
        !dobCell ||
          XLSX.SSF.is_date(dobCell.z ?? "") ||
          (typeof dobRaw === "number" && dobRaw > 9999),
      ),
      fatherPid: parsePidRef(father),
      motherPid: parsePidRef(mother),
      spousePid: parsePidRef(get(arr, "spousePid")),
      siblingNumber: parseNum(get(arr, "siblingNumber")),
      identity: parseYesNo(get(arr, "identity")),
      alive: parseYesNo(get(arr, "alive")),
      whoseSide: norm(get(arr, "whoseSide")) || null,
      place: norm(get(arr, "place")) || null,
      comment:
        get(arr, "comment") === null ||
        get(arr, "comment") === undefined ||
        get(arr, "comment") === ""
          ? null
          : String(get(arr, "comment")),
    };
    if (updateInput) {
      const patch: Partial<Person> = {};
      for (const key of Object.keys(person) as (keyof Person)[]) {
        if (key === "pid" || key === "spousePid") continue;
        // A blank or unknown parent sentinel is never a request to erase an existing value.
        const value = person[key];
        if (norm(get(arr, key)) && value !== null) Object.assign(patch, { [key]: value });
      }
      updateInput.patches.set(pid, patch);
      hasPartnerData ||= !!person.spousePid || !!norm(get(arr, "marriages"));
      people.push(person);
      continue;
    }
    if (!norm(get(arr, "name")))
      warnings.push(`${pid}: missing name — using Person ID as the name.`);
    const rawRow = Object.fromEntries(
      arr.flatMap((value, i) =>
        value !== null && value !== undefined && value !== ""
          ? [[XLSX.utils.encode_col(i), value]]
          : [],
      ),
    );
    raw.set(pid, JSON.stringify(rawRow));
    people.push(person);
    const extra = norm(get(arr, "marriages"));
    if (extra) {
      let parsed: z.infer<typeof marriageInput>;
      try {
        parsed = marriageInput.parse(JSON.parse(extra));
      } catch {
        throw new Error(`Invalid Marriages data for ${pid} at row ${r + 1}`);
      }
      for (const m of parsed) {
        const [partnerA, partnerB] = [pid, m.partnerPid].sort();
        const key = `${partnerA}|${partnerB}`;
        const marriage = {
          partnerA,
          partnerB,
          isPrimary: m.isPrimary,
          date: m.date,
          place: m.place,
          status: m.status,
        };
        if (
          explicitMarriages.has(key) &&
          JSON.stringify(explicitMarriages.get(key)) !== JSON.stringify(marriage)
        )
          throw new Error(`Conflicting Marriages data for ${partnerA} and ${partnerB}`);
        explicitMarriages.set(key, marriage);
      }
    }
  }
  if (!people.length) throw new Error("No people found; existing family was kept");
  if (update && updateInput) {
    for (const [pid, patch] of updateInput.patches) {
      for (const key of ["fatherPid", "motherPid"] as const) {
        const parent = patch[key];
        if (parent && parent === pid)
          conflict(`${pid}: ${HEADERS[key]} refers to the same person.`);
        else if (parent && !known.has(parent) && !update.existingPids.has(parent))
          conflict(`${pid}: ${HEADERS[key]} "${parent}" is not in the file or the current family.`);
      }
    }
    if (hasPartnerData)
      warnings.push("Partner columns are ignored in Add/update mode. Existing partners are kept.");
  }
  const marriages = new Map<string, TransferMarriage>();
  for (const p of update ? [] : people) {
    for (const key of ["fatherPid", "motherPid", "spousePid"] as const) {
      const pid = p[key];
      if (pid && (!known.has(pid) || pid === p.pid)) {
        warnings.push(
          `${p.pid}: ${key} "${pid}" ${pid === p.pid ? "is a self reference" : "not found"} — dropped.`,
        );
        p[key] = null;
      }
    }
    if (p.spousePid) {
      const [partnerA, partnerB] = [p.pid, p.spousePid].sort();
      marriages.set(`${partnerA}|${partnerB}`, {
        partnerA,
        partnerB,
        isPrimary: true,
        date: null,
        place: null,
        status: null,
      });
    }
  }
  for (const [key, m] of explicitMarriages) {
    if (!known.has(m.partnerA) || !known.has(m.partnerB) || m.partnerA === m.partnerB) {
      warnings.push(`Marriage ${key}: invalid partner reference — dropped.`);
      continue;
    }
    marriages.set(key, m);
  }
  if (!update) relationshipWarnings(people, warnings);
  return {
    people,
    marriages: [...marriages.values()].sort(
      (a, b) => a.partnerA.localeCompare(b.partnerA) || a.partnerB.localeCompare(b.partnerB),
    ),
    raw,
    updateInput,
    format: csv ? "csv" : /\.xlsm$/i.test(filename) ? "xlsm" : "xlsx",
    template: csv ? undefined : bytes,
    report: {
      persons: people.length,
      marriages: marriages.size,
      warnings,
      genderNormalized,
      parentsAsDna,
      skippedRows,
      durationMs: Date.now() - start,
    },
  };
}

/** Import a workbook or CSV; replaces the current family atomically and saves undo history. */
export function importWorkbook(bytes: Uint8Array, filename: string, preview = false): ImportReport {
  const parsed = parseWorkbook(bytes, filename);
  return preview ? parsed.report : applyImport(parsed, filename);
}
