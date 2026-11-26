import * as XLSX from "xlsx";
import { posix } from "node:path";
import type { Person } from "@ft/shared";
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
import { dateValue } from "./import.ts";
import { familySheetName, reservedRows } from "./sheet.ts";
import { attribute, dataSheetPath, workbookStrings } from "./xml.ts";

function moveFormula(formula: string, rows: number): string {
  // Quoted strings, quoted sheet names and structured references are literals.
  return formula
    .split(/("(?:[^"]|"")*"|'(?:[^']|'')*'|\[[^\]]*\])/g)
    .map((part, i) =>
      i % 2
        ? part
        : part.replace(
            /(?<![A-Za-z0-9_.])(\$?[A-Z]{1,3})(\$?)([1-9]\d*)(?![A-Za-z0-9_(])/g,
            (reference, column: string, absolute: string, row: string) => {
              if (absolute || XLSX.utils.decode_col(column.replace("$", "")) >= 16384)
                return reference;
              return `${column}${Number(row) + rows}`;
            },
          ),
    )
    .join("");
}

function xmlText(value: string): string {
  return (
    value
      .replace(/_x[0-9a-f]{4}_/gi, (s) => `_x005F_${s.slice(1)}`)
      // Excel stores XML-forbidden control characters using _xHHHH_ escapes.
      .replace(
        // eslint-disable-next-line no-control-regex -- Encode XML-forbidden control characters.
        /[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/g,
        (c) => `_x${c.charCodeAt(0).toString(16).padStart(4, "0")}_`,
      )
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
  );
}
function cellXml(address: string, value: unknown, original?: string): string {
  const open = original?.match(/^<c\b([^>]*?)(?:\/>|>)/)?.[1] ?? ` r="${address}"`;
  const attrs = open.replace(/\s+t="[^"]*"/g, "");
  if (value === null || value === undefined || value === "") return `<c${attrs}/>`;
  if (typeof value === "number") return `<c${attrs}><v>${value}</v></c>`;
  const text = String(value);
  if (text.length > 32767)
    throw new Error(
      `Cell ${address} exceeds Excel's 32,767-character limit; use GEDCOM for this family`,
    );
  return `<c${attrs} t="inlineStr"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`;
}
function equivalent(
  key: Field,
  value: unknown,
  cell: XLSX.CellObject | undefined,
  person: Person,
  date1904: boolean,
): boolean {
  if (key === "marriages") return false;
  const target = person[key];
  if (key === "gender") return parseGender(value).gender === target;
  if (key === "fatherPid" || key === "motherPid" || key === "spousePid")
    return parsePidRef(value) === target;
  if (key === "identity" || key === "alive") return parseYesNo(value) === target;
  if (key === "sortOrder" || key === "siblingNumber") return parseNum(value) === target;
  if (key === "dob")
    return (
      dateValue(
        value,
        date1904,
        XLSX.SSF.is_date(cell?.z ?? "") || (typeof value === "number" && value > 9999),
      ) === target
    );
  if (key === "comment")
    return (
      (value === null || value === undefined || value === "" ? null : String(value)) === target
    );
  return (norm(value) || null) === target;
}

/** Patch the original OpenXML package. Every unrelated part keeps its exact bytes. */
export function updateTemplate(
  bytes: Uint8Array,
  people: Person[],
  values: (p: Person) => Record<Field, unknown>,
  macroEnabled = true,
): Uint8Array {
  const archive = openArchive(bytes);
  const wb = XLSX.read(bytes, { type: "array", cellNF: true });
  const name = familySheetName(wb);
  const ws = wb.Sheets[name];
  const bookXml = archive.text("xl/workbook.xml");
  const relsPath = "xl/_rels/workbook.xml.rels";
  let rels = archive.text(relsPath);
  const path = dataSheetPath(archive, name);
  let sheetXml = archive.text(path);
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
  const strings = workbookStrings(archive, path);
  const valueAt = (r: number, c: number) => {
    const address = XLSX.utils.encode_cell({ r, c });
    const cell = ws[address];
    return strings.get(address) ?? (cell?.t === "e" ? null : cell?.v);
  };
  const header = Array.from({ length: range.e.c + 1 }, (_, c) => valueAt(0, c));
  const columns = resolveHeaders(header);
  if (columns.pid === undefined) throw new Error("Original workbook has no Person ID column");
  const reserved = reservedRows(header, columns, range.e.r, valueAt);
  const updates = new Map<number, Map<number, unknown>>();
  const put = (r: number, c: number, v: unknown) => {
    if (!updates.has(r)) updates.set(r, new Map());
    updates.get(r)!.set(c, v);
  };
  for (const key of Object.keys(HEADERS) as Field[]) {
    if (columns[key] === undefined) {
      columns[key] = ++range.e.c;
      put(0, columns[key]!, HEADERS[key]);
    }
  }
  const byPid = new Map(people.map((p) => [p.pid, p]));
  const written = new Set<string>();
  const deletedRows = new Set<number>();
  const appendedRows = new Set<number>();
  const sourceColumns = new Set(Object.values(columns));
  const formulaRows = new Map<number, number>();
  for (const [address, cell] of Object.entries(ws)) {
    if (address.startsWith("!") || !cell.f) continue;
    const { r, c } = XLSX.utils.decode_cell(address);
    if (r > 0 && !sourceColumns.has(c)) formulaRows.set(r, (formulaRows.get(r) ?? 0) + 1);
  }
  const formulaRow = [...formulaRows].sort((a, b) => b[1] - a[1])[0]?.[0];
  const write = (r: number, person: Person, existing = false) => {
    const row = values(person);
    for (const key of Object.keys(HEADERS) as Field[]) {
      const c = columns[key]!;
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      // Retain formulas and original date formats when the modeled value has not changed.
      if (
        existing &&
        equivalent(key, valueAt(r, c), cell, person, !!wb.Workbook?.WBProps?.date1904)
      )
        continue;
      if (!cell && (row[key] === "" || row[key] === null)) continue;
      if (key === "marriages" && norm(cell?.v) === norm(row[key])) continue;
      put(r, c, row[key]);
    }
  };
  for (let r = 1; r <= range.e.r; r++) {
    const pid = norm(valueAt(r, columns.pid));
    if (!pid) continue;
    const person = byPid.get(pid);
    // Clear unused reservations so a newly added person cannot make the
    // whole preallocated block look like populated records on re-import.
    if (!person && reserved.has(r)) put(r, columns.pid, null);
    else if (!person || written.has(pid)) deletedRows.add(r);
    else {
      write(r, person, true);
      written.add(pid);
    }
  }
  let nextRow = range.e.r + 1;
  for (const person of people)
    if (!written.has(person.pid)) {
      appendedRows.add(nextRow);
      write(nextRow++, person);
    }
  range.e.r = Math.max(range.e.r, nextRow - 1);
  if (range.e.r >= 1048576 || range.e.c >= 16384)
    throw new Error("Export exceeds Excel worksheet limits");

  const rowXml = new Map<number, string>();
  const sheetData = /<sheetData\b[^>]*?(?:\/>|>[\s\S]*?<\/sheetData>)/.exec(sheetXml);
  if (!sheetData) throw new Error("Original worksheet has no sheetData element");
  for (const m of sheetData[0].matchAll(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)) {
    const index = Number(attribute(m[0].slice(0, m[0].indexOf(">") + 1), "r")) - 1;
    if (!Number.isInteger(index) || index < 0)
      throw new Error("Original worksheet has an invalid row number");
    if (deletedRows.has(index)) continue;
    // Shared formula followers depend on a master cell which may have been deleted
    // or edited. Expand them using the reader's resolved formula before patching.
    const expanded = m[0].replace(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, (cellXml) => {
      if (!/<f\b[^>]*\bt="shared"/.test(cellXml)) return cellXml;
      const address = attribute(cellXml.slice(0, cellXml.indexOf(">") + 1), "r");
      const formula = address && ws[address]?.f;
      return formula
        ? cellXml.replace(/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/, () => `<f>${xmlText(formula)}</f>`)
        : cellXml;
    });
    rowXml.set(index, expanded);
  }
  for (const [r, changes] of updates) {
    const original = rowXml.get(r);
    const attrs = original?.match(/^<row\b([^>]*?)(?:\/>|>)/)?.[1] ?? ` r="${r + 1}"`;
    const cells = new Map<number, string>();
    if (appendedRows.has(r) && formulaRow !== undefined) {
      for (let c = 0; c <= range.e.c; c++) {
        const source = ws[XLSX.utils.encode_cell({ r: formulaRow, c })];
        if (sourceColumns.has(c) || !source?.f) continue;
        const address = XLSX.utils.encode_cell({ r, c });
        cells.set(
          c,
          `<c r="${address}"><f>${xmlText(moveFormula(source.f, r - formulaRow))}</f><v>0</v></c>`,
        );
      }
    }
    for (const m of original?.matchAll(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
      const address = attribute(m[0].slice(0, m[0].indexOf(">") + 1), "r");
      if (address) cells.set(XLSX.utils.decode_cell(address).c, m[0]);
    }
    for (const [c, value] of changes)
      cells.set(c, cellXml(XLSX.utils.encode_cell({ r, c }), value, cells.get(c)));
    rowXml.set(
      r,
      `<row${attrs}>${[...cells]
        .sort(([a], [b]) => a - b)
        .map(([, value]) => value)
        .join("")}</row>`,
    );
  }
  sheetXml = sheetXml.replace(
    sheetData[0],
    () =>
      `<sheetData>${[...rowXml]
        .sort(([a], [b]) => a - b)
        .map(([, value]) => value)
        .join("")}</sheetData>`,
  );
  sheetXml = sheetXml.replace(
    /<dimension\b[^>]*\/>/,
    `<dimension ref="${XLSX.utils.encode_range(range)}"/>`,
  );
  // Extend filters to include newly added people and source columns.
  sheetXml = sheetXml.replace(
    /<autoFilter\b([^>]*?)ref="[^"]*"/,
    `<autoFilter$1ref="${XLSX.utils.encode_range(range)}"`,
  );
  archive.set(path, sheetXml);

  // Excel rebuilds formula dependencies and refreshes cached derived values on open.
  const calc = '<calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/>';
  archive.set(
    "xl/workbook.xml",
    /<calcPr\b[^>]*\/>/.test(bookXml)
      ? bookXml.replace(/<calcPr\b[^>]*\/>/, calc)
      : bookXml.replace("</workbook>", `${calc}</workbook>`),
  );
  for (const m of rels.matchAll(/<Relationship\b[^>]*\/>/g)) {
    if (attribute(m[0], "Type")?.endsWith("/calcChain")) {
      const chain = attribute(m[0], "Target");
      if (chain) archive.remove(chain.startsWith("/") ? chain.slice(1) : posix.join("xl", chain));
      rels = rels.replace(m[0], "");
    }
  }
  archive.set(relsPath, rels);
  archive.set(
    "[Content_Types].xml",
    archive
      .text("[Content_Types].xml")
      .replace(/<Override\b[^>]*PartName="[^"]*calcChain.xml"[^>]*\/>/g, "")
      .replace(
        /application\/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main\+xml/g,
        macroEnabled
          ? "application/vnd.ms-excel.sheet.macroEnabled.main+xml"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
      ),
  );
  return archive.bytes();
}
