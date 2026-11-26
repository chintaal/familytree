import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import * as XLSX from "xlsx";

// Set before importing database consumers. Each test file has its own process.
process.env.FT_DB_PATH = ":memory:";
const { db, allPersons, allMarriages, getMeta, loadTemplate, resetData } =
  await import("../src/db/db.ts");
const { importWorkbook } = await import("../src/excel/import.ts");

function workbook(rows: unknown[][]): Uint8Array {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ["Person ID", "Name", "Fathers PID", "Mother PID", "Spouse PID", "Gender"],
      ...rows,
    ]),
    "Data",
  );
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

beforeEach(() => resetData());
after(() => db().close());

test("duplicate IDs retain the first person's fields and relationships", () => {
  const report = importWorkbook(
    workbook([
      ["P1", "First", "P2", null, null, "m"],
      ["P2", "Parent", "DNA", null, null, "F"],
      ["P1", "Duplicate", null, null, "P2", "F"],
    ]),
    "duplicate.xlsx",
  );
  const first = allPersons().find((p) => p.pid === "P1")!;
  assert.equal(first.name, "First");
  assert.equal(first.gender, "M");
  assert.equal(first.fatherPid, "P2");
  assert.equal(first.spousePid, null);
  assert.deepEqual(allMarriages(), []);
  assert.equal(report.persons, 2);
  assert.match(report.warnings.join("\n"), /Duplicate Person ID/);
  assert.deepEqual(db().prepare("PRAGMA foreign_key_check").all(), []);
});

test("a failed replacement rolls back people, relationships, template and metadata", () => {
  importWorkbook(
    workbook([
      ["P1", "Original", null, null, "P2", "M"],
      ["P2", "Partner", null, null, "P1", "F"],
      ["P3", "Child", "P1", "P2", null, "U"],
    ]),
    "original.xlsx",
  );
  const people = allPersons();
  const marriages = allMarriages();
  const template = loadTemplate();
  const importedAt = getMeta("imported_at");
  const imports = db().prepare("SELECT * FROM import_run").all();
  // Simulate a database write failure after deletion and template replacement.
  db().exec(`CREATE TRIGGER reject_import BEFORE INSERT ON import_run
    BEGIN SELECT RAISE(ABORT, 'simulated write failure'); END`);
  try {
    assert.throws(
      () => importWorkbook(workbook([["P4", "Replacement"]]), "replacement.xlsx"),
      /simulated write failure/,
    );
    assert.deepEqual(allPersons(), people);
    assert.deepEqual(allMarriages(), marriages);
    assert.deepEqual(loadTemplate(), template);
    assert.equal(getMeta("source_filename"), "original.xlsx");
    assert.equal(getMeta("imported_at"), importedAt);
    assert.deepEqual(db().prepare("SELECT * FROM import_run").all(), imports);
    assert.equal(db().prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  } finally {
    db().exec("DROP TRIGGER reject_import");
  }
});

test("invalid workbooks leave existing data intact", () => {
  importWorkbook(workbook([["P1", "Original"]]), "original.xlsx");
  const people = allPersons();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Other"], [42]]), "Other");
  assert.throws(
    () => importWorkbook(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), "invalid.xlsx"),
    /could not find a "Name" column/i,
  );
  assert.deepEqual(allPersons(), people);
});
