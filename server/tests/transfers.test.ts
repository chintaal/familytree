import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import * as XLSX from "xlsx";
import type { ImportMode, ImportPreview, ImportReport, Person } from "../../shared/types.ts";

process.env.FT_DB_PATH = ":memory:";
const {
  db,
  allPersons,
  allMarriages,
  insertPerson,
  insertMarriage,
  updatePerson,
  deletePerson,
  resetData,
  loadTemplate,
  getMeta,
  saveTemplate,
  setMeta,
} = await import("../src/db/db.ts");
const { importWorkbook, parseWorkbook } = await import("../src/excel/import.ts");
const { importGedcom, parseGedcom } = await import("../src/excel/gedcom.ts");
const { exportCsv, exportXlsx, exportXlsm, exportGedcom } = await import("../src/excel/export.ts");
const { openArchive } = await import("../src/excel/archive.ts");
const { createApp } = await import("../src/app.ts");
const { invalidateIndex } = await import("../src/services/genealogy.ts");
const { invalidateDerived } = await import("../src/services/derived.ts");
const app = createApp("/no-static-files-for-transfer-tests");
const enc = new TextEncoder();
function blank(pid: string, name: string): Person {
  return {
    pid,
    name,
    sortOrder: null,
    gender: "U",
    dob: null,
    fatherPid: null,
    motherPid: null,
    spousePid: null,
    siblingNumber: null,
    identity: null,
    alive: null,
    whoseSide: null,
    place: null,
    comment: null,
  };
}
function seed() {
  const people: Person[] = [
    {
      ...blank("001", '=Asha, கோபால் "Tree"'),
      gender: "F",
      dob: "1900-02",
      alive: false,
      identity: false,
      sortOrder: 4,
      place: "Bengaluru",
      comment: "First line\r\nSecond line\n  Third @home _x000A_",
      spousePid: "F1",
    },
    {
      ...blank("F1", "Alex /Surname/"),
      gender: "U",
      dob: "ABT 1900",
      alive: true,
      identity: true,
      sortOrder: 2,
      spousePid: "001",
      whoseSide: "Branch A",
    },
    {
      ...blank("I1", "Child"),
      fatherPid: "F1",
      motherPid: "001",
      siblingNumber: 2,
      dob: "2020-02-29",
      sortOrder: 3,
      comment: "'literal apostrophe",
    },
    { ...blank("G1", "Other partner"), sortOrder: 1, comment: "+SUM(A1:A2)" },
  ];
  for (const p of people) insertPerson({ ...p, fatherPid: null, motherPid: null, spousePid: null });
  for (const p of people) updatePerson(p.pid, p);
  insertMarriage("001", "F1", true);
  insertMarriage("001", "G1", false);
  db()
    .prepare("UPDATE marriage SET m_date=?,m_place=?,status=? WHERE partner_a=? AND partner_b=?")
    .run("1980-05-17", "New Delhi", "divorced", "001", "G1");
  invalidateIndex();
  invalidateDerived();
}
function snapshot() {
  return {
    people: allPersons().sort((a, b) => a.pid.localeCompare(b.pid)),
    marriages: allMarriages()
      .map(({ id: _id, ...m }) => m)
      .sort((a, b) => a.partnerA.localeCompare(b.partnerA) || a.partnerB.localeCompare(b.partnerB)),
  };
}
function workbook(rows: unknown[][], headers = ["Person ID", "Name"]): Uint8Array {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([headers, ...rows]), "Data");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Untouched", 42]]), "Other sheet");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}
async function upload(
  bytes: Uint8Array | string,
  name: string,
  fields: Record<string, string> = {},
) {
  const body = new FormData();
  body.append("file", new File([typeof bytes === "string" ? bytes : new Uint8Array(bytes)], name));
  for (const [key, value] of Object.entries(fields)) body.append(key, value);
  return app.request("/api/import", { method: "POST", body });
}
async function preview(
  bytes: Uint8Array | string,
  name: string,
  mode: ImportMode = "replace",
): Promise<ImportPreview> {
  const response = await upload(bytes, name, { preview: "true", mode });
  assert.equal(response.status, 200, await response.clone().text());
  return response.json();
}

beforeEach(() => {
  db().exec("PRAGMA defer_foreign_keys=ON");
  resetData();
  db().exec("DELETE FROM app_meta; DELETE FROM place_location; DELETE FROM change_history");
  invalidateIndex();
  invalidateDerived();
});
after(() => db().close());

for (const format of ["csv", "xlsx", "xlsm", "gedcom"] as const)
  test(`${format} preserves every person field, Unicode, multiline text and multiple partner details`, () => {
    seed();
    const before = snapshot();
    if (format === "csv") importWorkbook(enc.encode(exportCsv()), "roundtrip.csv");
    else if (format === "gedcom") {
      const text = exportGedcom();
      assert.ok(text.split(/\r\n/).every((line) => Buffer.byteLength(line, "utf8") < 255));
      importGedcom(enc.encode(text), "roundtrip.ged");
    } else importWorkbook(format === "xlsx" ? exportXlsx() : exportXlsm(), `roundtrip.${format}`);
    assert.deepEqual(snapshot(), before);
    assert.deepEqual(db().prepare("PRAGMA foreign_key_check").all(), []);
  });

test("CSV preserves string IDs, legacy headers and quoted CRLF; malformed CSV cannot replace data", () => {
  const bytes = enc.encode(
    '\uFEFFPID;Name;FatherPID;Alive;Comment\r\n0001;"A; B";DNA;false;"line1\r\nline2"\r\n0002;Child;0001;true;ok\r\n',
  );
  importWorkbook(bytes, "family.csv");
  assert.equal(allPersons()[0].pid, "0001");
  assert.equal(allPersons()[1].fatherPid, "0001");
  assert.equal(allPersons()[0].comment, "line1\r\nline2");
  assert.equal(allPersons()[0].alive, false);
  const before = snapshot();
  assert.throws(() => importWorkbook(enc.encode('PID,Name\nP1,"unclosed'), "bad.csv"), /unclosed/);
  assert.deepEqual(snapshot(), before);
});

test("Excel numeric dates respect the 1904 calendar while numeric years stay years", () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["Person ID", "Name", "DOB"],
    ["P1", "Date", 1],
    ["P2", "Year", 1904],
  ]);
  ws.C2.z = "yyyy-mm-dd";
  wb.Workbook = { WBProps: { date1904: true } };
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  const data = parseWorkbook(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), "dates.xlsx");
  assert.equal(data.people[0].dob, "1904-01-02");
  assert.equal(data.people[1].dob, "1904");
});

test("headers, empty imports, corrupt archives and oversized sheet ranges fail before writes", () => {
  seed();
  const before = snapshot();
  for (const [bytes, name, pattern] of [
    [
      workbook([["P1", "First", "Second"]], ["Person ID", "Name", "Name"]),
      "duplicate.xlsx",
      /Duplicate "Name"/,
    ],
    [workbook([]), "empty.xlsx", /no rows/],
    [enc.encode("not a zip"), "corrupt.xlsx", /damaged|valid/],
    [enc.encode("PID,Name\n,Missing ID"), "empty.csv", /No people/],
  ] as const)
    assert.throws(() => importWorkbook(bytes, name), pattern);
  const archive = openArchive(workbook([["P1", "Name"]]));
  archive.set(
    "xl/worksheets/sheet1.xml",
    archive.text("xl/worksheets/sheet1.xml").replace('ref="A1:B2"', 'ref="A1:ZZ99999"'),
  );
  assert.throws(() => parseWorkbook(archive.bytes(), "large.xlsx"), /exceeds/);
  assert.deepEqual(snapshot(), before);
});

test("XLSM edits preserve unrelated package parts, remove deleted and duplicate rows, add missing columns and new people", () => {
  const original = workbook([
    ["P1", "Original"],
    ["P2", "Delete me"],
    ["P1", "Duplicate"],
  ]);
  importWorkbook(original, "source.xlsx");
  updatePerson("P1", {
    name: "Updated & <name>",
    comment: "source\r\ncomment _x000D_",
    gender: "F",
    dob: "1990-12-31",
    alive: false,
    place: "Pune",
  });
  deletePerson("P2");
  insertPerson({ ...blank("P3", "Added"), fatherPid: "P1", sortOrder: 3 });
  const before = snapshot(),
    exported = exportXlsm();
  assert.equal(
    openArchive(exported).text("xl/worksheets/sheet2.xml"),
    openArchive(original).text("xl/worksheets/sheet2.xml"),
  );
  assert.equal(
    openArchive(exported).text("xl/styles.xml"),
    openArchive(original).text("xl/styles.xml"),
  );
  const out = XLSX.read(exported, { type: "array" });
  assert.ok(XLSX.utils.sheet_to_json(out.Sheets.Data, { header: 1 })[0]);
  importWorkbook(exported, "export.xlsm");
  assert.deepEqual(snapshot(), before);
  assert.equal(allPersons().length, 2);
});

test("a V1.8-style single sheet imports and exports without turning reserved IDs into people", async () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["Person ID", "Name", "Mother PID", "Comment", "Side 1", "Side 1 Updtd", "Side 3"],
    ["P0001", "Parent"],
    ["P0002"],
    ["P0003", "Child", "P0006", "_x000A_\r\nnote"],
    ["P0004", null, null, null, "Branch"],
    ["P0005"],
    ["P0006"],
    [null, 4],
  ]);
  ws.F4 = { t: "s", v: "Branch", f: '"Branch"' };
  ws.A9 = { t: "s", v: "P0007" };
  ws["!ref"] = "A1:G9";
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  const original = XLSX.write(wb, { type: "buffer", bookType: "xlsx", bookSST: true });
  const check = await preview(original, "V1.8.xlsx");
  assert.equal(check.report.persons, 4);
  assert.match(check.report.warnings[0], /3 unused Person IDs/);
  assert.equal(check.currentPersons, 0);
  const committed = await upload(original, "V1.8.xlsx", { token: check.token, confirm: "true" });
  assert.equal(committed.status, 200, await committed.clone().text());
  assert.equal(allPersons().find((p) => p.pid === "P0002")?.name, "P0002");
  assert.equal(allPersons().find((p) => p.pid === "P0003")?.motherPid, "P0006");
  assert.deepEqual(Array.from(loadTemplate()!.bytes), Array.from(original));

  // Reuse one reservation and append a person beyond the original worksheet.
  insertPerson(blank("P0005", "Filled slot"));
  insertPerson(blank("P0100", "Appended"));
  const response = await app.request("/api/export?format=xlsm");
  assert.equal(response.status, 200, await response.clone().text());
  const exported = new Uint8Array(await response.arrayBuffer());
  const out = XLSX.read(exported, { type: "array" });
  assert.deepEqual(out.SheetNames, ["Sheet1"]);
  assert.equal(out.Sheets.Sheet1.F4.f, ws.F4.f);
  assert.equal(out.Sheets.Sheet1.A6.v, "P0005");
  assert.equal(out.Sheets.Sheet1.B8.v, 4);
  assert.equal(
    openArchive(exported).text("xl/styles.xml"),
    openArchive(original).text("xl/styles.xml"),
  );
  const before = snapshot();
  importWorkbook(exported, "export.xlsm");
  assert.deepEqual(snapshot(), before);
});

test("multiple sheets without Data are ambiguous; ordinary ID-only rows keep their name fallback", () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([["Person ID", "Name"], ["P0001", "First"], ["P0002"]]);
  XLSX.utils.book_append_sheet(wb, ws, "Family");
  const write = () => XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Uint8Array;
  const result = parseWorkbook(write(), "family.xlsx");
  assert.equal(result.people[1].name, "P0002");
  XLSX.utils.book_append_sheet(wb, ws, "Other");
  assert.throws(() => parseWorkbook(write(), "family.xlsx"), /multiple sheets need a "Data" sheet/);
});

test("external GEDCOM resolves families and partial dates, keeps notes, and reports unsupported records", () => {
  const text =
    "0 HEAD\n1 CHAR UTF-8\n1 GEDC\n2 VERS 5.5.1\n0 @A@ INDI\n1 NAME Asha /Rao/\n1 SEX F\n1 BIRT\n2 DATE MAY 1900\n1 SOUR @S1@\n0 @C@ INDI\n1 NAME Child /Rao/\n1 NOTE first\n2 CONT next\n2 CONC  part\n0 @F@ FAM\n1 WIFE @A@\n1 CHIL @C@\n0 TRLR\n";
  const parsed = parseGedcom(enc.encode(text));
  assert.equal(parsed.people[1].motherPid, "A");
  assert.equal(parsed.people[0].dob, "1900-05");
  assert.equal(parsed.people[1].comment, "first\nnext part");
  assert.ok(parsed.report.warnings.length);
  assert.throws(() => parseGedcom(enc.encode(text.replace("0 TRLR\n", ""))), /trailer/);
  assert.throws(
    () => parseGedcom(enc.encode(text.replace("0 @C@ INDI", "0 @A@ INDI"))),
    /Duplicate/,
  );
});

test("workbook additions receive derived formulas with relative rows shifted and absolute references retained", () => {
  const wb = XLSX.read(workbook([["P1", "First", 10]], ["Person ID", "Name", "Derived"]), {
    type: "array",
  });
  wb.Sheets.Data.C2 = { t: "n", v: 10, f: 'IF(B2="B2",$A2&$B$2,LOG10(10))' };
  const original = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  importWorkbook(original, "formulas.xlsx");
  insertPerson(blank("P2", "Added"));
  const exported = exportXlsm();
  const out = XLSX.read(exported, { type: "array" });
  assert.equal(out.Sheets.Data.C2.f, wb.Sheets.Data.C2.f);
  assert.equal(out.Sheets.Data.C3.f, 'IF(B3="B2",$A3&$B$2,LOG10(10))');
  importWorkbook(exported, "formulas.xlsm");
  assert.equal(allPersons().length, 2);
});

test("deleting the master row of a shared formula leaves retained followers valid", () => {
  const original = workbook(
    [
      ["P1", "First", null, 1],
      ["P2", "Second", null, 2],
    ],
    ["Person ID", "Name", "Spacer", "Derived"],
  );
  const archive = openArchive(original);
  archive.set(
    "xl/worksheets/sheet1.xml",
    archive
      .text("xl/worksheets/sheet1.xml")
      .replace(
        '<c r="D2"><v>1</v></c>',
        () => '<c r="D2"><f t="shared" ref="D2:D3" si="0">A2&amp;"$&amp;"</f><v>1</v></c>',
      )
      .replace('<c r="D3"><v>2</v></c>', '<c r="C3"/><c r="D3"><f t="shared" si="0"/><v>2</v></c>'),
  );
  importWorkbook(archive.bytes(), "shared.xlsx");
  deletePerson("P1");
  const out = XLSX.read(exportXlsm(), { type: "array" });
  assert.equal(out.Sheets.Data.D3.f, 'A3&"$&"');
});

test("preview makes no writes, confirmed import invalidates caches, and undo restores full earlier family", async () => {
  seed();
  const before = snapshot();
  db()
    .prepare("INSERT INTO file_blob(hash,bytes) VALUES(?,?)")
    .run("hash", Buffer.from("original attachment"));
  db()
    .prepare(
      "INSERT INTO attachment(id,pid,filename,mime,size,caption,hash,created_at) VALUES(?,?,?,?,?,?,?,?)",
    )
    .run("attachment", "001", "photo.txt", "text/plain", 19, "Caption", "hash", "2020-01-01");
  db()
    .prepare("INSERT INTO place_location(place,latitude,longitude) VALUES(?,?,?)")
    .run("Pune", 18.5, 73.8);
  const bytes = workbook([["NEW", "New family"]]);
  const prev = await preview(bytes, "new.xlsx");
  assert.equal(prev.currentPersons, 4);
  assert.equal(prev.report.persons, 1);
  assert.equal(prev.sample[0].name, "New family");
  assert.deepEqual(snapshot(), before);
  assert.equal(db().prepare("SELECT count(*) AS n FROM change_history").get()?.n, 0);
  assert.equal((await upload(bytes, "new.xlsx")).status, 409);
  const committed = await upload(bytes, "new.xlsx", { token: prev.token, confirm: "true" });
  assert.equal(committed.status, 200, await committed.clone().text());
  const report = (await committed.json()) as ImportReport;
  assert.ok(report.historyId && report.undoToken);
  assert.equal(allPersons()[0].pid, "NEW");
  assert.equal((await (await app.request("/api/graph")).json()).nodes.length, 1);
  assert.equal(db().prepare("SELECT count(*) AS n FROM attachment").get()?.n, 0);
  const undone = await app.request("/api/import/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ historyId: report.historyId, token: report.undoToken }),
  });
  assert.equal(undone.status, 200, await undone.clone().text());
  assert.deepEqual(snapshot(), before);
  assert.equal(db().prepare("SELECT caption FROM attachment").get()?.caption, "Caption");
  assert.equal(db().prepare("SELECT latitude FROM place_location").get()?.latitude, 18.5);
  assert.equal(loadTemplate(), null);
});

test("preview tokens reject changed bytes, changed filenames and intervening edits", async () => {
  seed();
  const bytes = workbook([["NEW", "New family"]]);
  const prev = await preview(bytes, "new.xlsx");
  assert.equal(
    (
      await upload(workbook([["OTHER", "Changed bytes"]]), "new.xlsx", {
        confirm: "true",
        token: prev.token,
      })
    ).status,
    409,
  );
  assert.equal(
    (await upload(bytes, "renamed.xlsx", { confirm: "true", token: prev.token })).status,
    409,
  );
  updatePerson("001", { name: "An edit after preview" });
  assert.equal(
    (await upload(bytes, "new.xlsx", { confirm: "true", token: prev.token })).status,
    409,
  );
  assert.equal(allPersons().find((p) => p.pid === "001")?.name, "An edit after preview");
});

test("undo refuses to erase edits made after import", async () => {
  const bytes = workbook([["NEW", "New family"]]);
  const prev = await preview(bytes, "new.xlsx");
  const report = (await (
    await upload(bytes, "new.xlsx", { token: prev.token, confirm: "true" })
  ).json()) as ImportReport;
  updatePerson("NEW", { name: "Edit after import" });
  const response = await app.request("/api/import/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ historyId: report.historyId, token: report.undoToken }),
  });
  assert.equal(response.status, 409);
  assert.equal(allPersons()[0].name, "Edit after import");
});

test("ID-based CSV updates preview changes, preserve unrelated state, and can be undone", async () => {
  seed();
  const before = snapshot();
  const template = workbook([["001", "Original template"]]);
  saveTemplate("original.xlsx", template);
  setMeta("source_filename", "original.xlsx");
  const attach = new FormData();
  attach.set("file", new File(["keep"], "source.txt", { type: "text/plain" }));
  assert.equal(
    (await app.request("/api/persons/I1/attachments", { method: "POST", body: attach })).status,
    201,
  );
  db().prepare("INSERT INTO place_location VALUES (?,?,?)").run("Pune", 18.5, 73.8);
  await app.request("/api/graph");
  const csv = [
    "PID,Name,DOB,Comment,FatherPID,MotherPID,Alive,SpousePID",
    "I1,Updated child,,,,DNA,false,G1",
    "NEW,New child,,,I1,P2,,",
    "P2,New parent,,,,,,",
    "F1,,,,,,,",
  ].join("\n");
  const prev = await preview(csv, "updates.csv", "update");
  assert.deepEqual(prev.report.updates, {
    added: ["NEW", "P2"],
    changed: [{ pid: "I1", fields: ["name", "alive"] }],
    unchanged: 1,
    conflicts: [],
  });
  assert.equal(prev.updateSample?.[0].changes[0].before, "Child");
  assert.match(prev.report.warnings[0], /Partner columns are ignored/);
  assert.deepEqual(snapshot(), before);
  const confirm = { token: prev.token, confirm: "true" };
  assert.equal((await upload(csv, "updates.csv", confirm)).status, 409);
  const committed = await upload(csv, "updates.csv", { ...confirm, mode: "update" });
  assert.equal(committed.status, 200, await committed.clone().text());
  const report = (await committed.json()) as ImportReport;
  assert.ok(report.historyId && report.undoToken);
  assert.equal((await (await app.request("/api/graph")).json()).nodes.length, 6);
  const current = snapshot();
  const child = before.people.find((p) => p.pid === "I1")!;
  assert.deepEqual(
    current.people.find((p) => p.pid === "I1"),
    {
      ...child,
      name: "Updated child",
      alive: false,
    },
  );
  assert.equal(current.people.find((p) => p.pid === "NEW")?.motherPid, "P2");
  assert.deepEqual(current.marriages, before.marriages);
  assert.equal(db().prepare("SELECT count(*) AS n FROM attachment").get()?.n, 1);
  assert.equal(db().prepare("SELECT latitude FROM place_location").get()?.latitude, 18.5);
  assert.equal(getMeta("source_filename"), "original.xlsx");
  assert.deepEqual(Buffer.from(loadTemplate()!.bytes), Buffer.from(template));
  const undone = await app.request("/api/import/undo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ historyId: report.historyId, token: report.undoToken }),
  });
  assert.equal(undone.status, 200, await undone.clone().text());
  assert.deepEqual(snapshot(), before);
  assert.equal(db().prepare("SELECT count(*) AS n FROM attachment").get()?.n, 1);
});

test("updates block duplicate IDs, missing references and ancestry cycles across the file boundary", async () => {
  seed();
  const before = snapshot();
  const csv = "PID,Name,FatherPID,MotherPID\nF1,,I1,\nNEW,One,MISSING,\nNEW,Two,,\n";
  const prev = await preview(csv, "conflicts.csv", "update");
  const conflicts = prev.report.updates?.conflicts.join("\n") ?? "";
  assert.match(conflicts, /Duplicate Person ID "NEW"/);
  assert.match(conflicts, /"MISSING" is not in the file/);
  assert.match(conflicts, /F1: parent link to "I1" would create an ancestry cycle/);
  assert.equal(
    (await upload(csv, "conflicts.csv", { mode: "update", token: prev.token, confirm: "true" }))
      .status,
    400,
  );
  assert.deepEqual(snapshot(), before);
  assert.equal(db().prepare("SELECT count(*) AS n FROM change_history").get()?.n, 0);
});

test("updates do not reject unrelated legacy ancestry cycles or silently apply invalid field values", async () => {
  seed();
  updatePerson("001", { motherPid: "I1" }); // A cycle already present in the database.
  const valid = await preview(
    "PID,Name,FatherPID\n001,Renamed parent,\nNEW,New child,G1\n",
    "valid.csv",
    "update",
  );
  assert.deepEqual(valid.report.updates?.conflicts, []);
  const invalid = await preview(
    "PID,Name,DOB,Alive\nI1,,1900-02-29,maybe\nUNNAMED,,,\n",
    "invalid.csv",
    "update",
  );
  const conflicts = invalid.report.updates?.conflicts.join("\n") ?? "";
  assert.match(conflicts, /I1: DOB is not a valid date/);
  assert.match(conflicts, /I1: unrecognized Alive/);
  assert.match(conflicts, /UNNAMED: a new person needs a name/);
});

test("XLSX updates reject stale previews and roll back all rows and history after a write failure", async () => {
  seed();
  const bytes = workbook([
    ["NEW", "New person"],
    ["I1", "Updated child"],
  ]);
  const stale = await preview(bytes, "updates.xlsx", "update");
  updatePerson("G1", { name: "Concurrent edit" });
  const confirm = { mode: "update", confirm: "true" };
  assert.equal(
    (await upload(bytes, "updates.xlsx", { ...confirm, token: stale.token })).status,
    409,
  );
  const before = snapshot();
  db().exec(`
    CREATE TEMP TRIGGER fail_update BEFORE UPDATE ON person
    WHEN NEW.pid='I1' BEGIN SELECT RAISE(ABORT, 'fixture rejects write'); END
  `);
  try {
    const fresh = await preview(bytes, "updates.xlsx", "update");
    assert.equal(
      (await upload(bytes, "updates.xlsx", { ...confirm, token: fresh.token })).status,
      500,
    );
    assert.deepEqual(snapshot(), before);
    assert.equal(db().prepare("SELECT count(*) AS n FROM change_history").get()?.n, 0);
  } finally {
    db().exec("DROP TRIGGER fail_update");
  }
  const fresh = await preview(bytes, "updates.xlsx", "update");
  assert.equal(
    (await upload(bytes, "updates.xlsx", { ...confirm, token: fresh.token })).status,
    200,
  );
  const noop = await preview(bytes, "updates.xlsx", "update");
  assert.equal(noop.report.updates?.unchanged, 2);
  assert.equal(
    (await upload(bytes, "updates.xlsx", { ...confirm, token: noop.token })).status,
    400,
  );
  assert.equal(db().prepare("SELECT count(*) AS n FROM change_history").get()?.n, 1);
});

test("every HTTP export has downloadable headers and errors remain JSON", async () => {
  assert.equal((await app.request("/api/export?format=xlsx")).status, 409);
  seed();
  for (const format of ["xlsm", "xlsx", "csv", "gedcom"]) {
    const response = await app.request(`/api/export?format=${format}`);
    assert.equal(response.status, 200, await response.clone().text());
    assert.match(
      response.headers.get("Content-Disposition")!,
      /^attachment; filename="family-tree-/,
    );
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
  const bad = await app.request("/api/export?format=typo");
  assert.equal(bad.status, 400);
  assert.ok((await bad.json()).error);
  assert.equal(getMeta("source_filename"), null);
});
