import assert from "node:assert/strict";
import { after, test } from "node:test";
import type { Person } from "@ft/shared";
process.env.FT_DB_PATH = ":memory:";
const { db, insertPerson } = await import("../src/db/db.ts");
const { ancestorTree, getIndex, invalidateIndex, qualityReport } =
  await import("../src/services/genealogy.ts");
after(() => db().close());
const person = (pid: string, parents: Partial<Person> = {}): Person => ({
  pid,
  sortOrder: null,
  name: pid,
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
  ...parents,
});
test("pedigrees retain a shared ancestor on both branches while cyclic links terminate", () => {
  for (const p of [
    person("A"),
    person("B", { fatherPid: "A" }),
    person("C", { fatherPid: "A" }),
    person("D", { fatherPid: "B", motherPid: "C" }),
  ])
    insertPerson(p);
  invalidateIndex();
  const tree = ancestorTree("D")!;
  assert.equal(tree.father!.father!.pid, "A");
  assert.equal(tree.mother!.father!.pid, "A");
  db().prepare("UPDATE person SET father_pid='D' WHERE pid='A'").run();
  invalidateIndex();
  assert.ok(qualityReport().cycles.length);
  assert.ok(ancestorTree("D", 12));
});
test("legacy repeated parent links count a child only once", () => {
  insertPerson(person("E", { fatherPid: "B", motherPid: "B" }));
  invalidateIndex();
  assert.equal(
    getIndex()
      .kids.get("B")!
      .filter((pid) => pid === "E").length,
    1,
  );
});
