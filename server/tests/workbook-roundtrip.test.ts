import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import * as XLSX from "xlsx";

// Deliberately override even an explicit FT_DB_PATH: validation is never a data import.
process.env.FT_DB_PATH = ":memory:";
const { DEFAULT_XLSM } = await import("../src/config.ts");
const { db, allPersons, allMarriages } = await import("../src/db/db.ts");
const { importWorkbook } = await import("../src/excel/import.ts");
const { exportXlsm } = await import("../src/excel/export.ts");
const { HEADERS, norm } = await import("../src/excel/columns.ts");

after(() => db().close());

test("canonical workbook round-trips all Person fields, marriages, sheets and VBA", () => {
  const original = readFileSync(DEFAULT_XLSM);
  const report = importWorkbook(original, "original.xlsm");
  const people = allPersons();
  const marriages = allMarriages();
  assert.ok(report.persons > 0, "fixture must contain people");
  const exported = exportXlsm();
  importWorkbook(exported, "roundtrip.xlsm");
  assert.deepEqual(allPersons(), people);
  assert.deepEqual(allMarriages(), marriages);

  const before = XLSX.read(original, { type: "buffer", bookVBA: true });
  const after = XLSX.read(exported, { type: "array", bookVBA: true });
  assert.deepEqual(after.SheetNames, before.SheetNames);
  assert.ok(before.vbaraw?.length, "fixture must contain VBA");
  assert.deepEqual(after.vbaraw, before.vbaraw);
  // Source columns (e.g. formula-backed Spouse PID) are deliberately overwritten.
  const sourceColumns = new Set(
    Object.entries(before.Sheets.Data)
      .filter(
        ([address, cell]) =>
          !address.startsWith("!") &&
          XLSX.utils.decode_cell(address).r === 0 &&
          Object.values(HEADERS).some(
            (header) => header.toLowerCase() === norm(cell.v).toLowerCase(),
          ),
      )
      .map(([address]) => XLSX.utils.decode_cell(address).c),
  );
  for (const sheet of before.SheetNames) {
    for (const [address, cell] of Object.entries(before.Sheets[sheet])) {
      if (address.startsWith("!") || !cell.f) continue;
      if (sheet === "Data" && sourceColumns.has(XLSX.utils.decode_cell(address).c)) continue;
      assert.equal(after.Sheets[sheet][address]?.f, cell.f, `${sheet}!${address}`);
    }
  }
});
