import assert from "node:assert/strict";
import { test, after } from "node:test";
import type {
  CitationInput,
  CitationView,
  GenealogySource,
  HistoryEntry,
  ImportPreview,
  ImportReport,
  PersonView,
} from "@ft/shared";

process.env.FT_DB_PATH = ":memory:";
const { createApp } = await import("../src/app.ts");
const { db } = await import("../src/db/db.ts");
const app = createApp();
after(() => db().close());

const call = (path: string, method = "GET", body?: unknown) =>
  app.request(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function json<T>(response: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await response;
  assert.equal(r.status, status, await r.clone().text());
  return r.json();
}
const person = (body: Partial<PersonView>) => json<PersonView>(call("/persons", "POST", body), 201);
const sources = () => json<GenealogySource[]>(call("/sources"));
const addSource = (body: Partial<GenealogySource>) =>
  json<GenealogySource>(call("/sources", "POST", body), 201);
const pathFor = (pid: string) => `/persons/${pid}/citations`;
const citations = (pid: string) => json<CitationView[]>(call(pathFor(pid)));
function cite(pid: string, input: Omit<CitationInput, "locator" | "note">) {
  return json<CitationView>(call(pathFor(pid), "POST", input), 201);
}
const history = () => json<HistoryEntry[]>(call("/history"));
async function undoLast() {
  const [last] = await history();
  const { token } = await json<{ token: string }>(call(`/history/${last.id}/preview`));
  await json(
    call(`/history/${last.id}/restore`, "POST", { confirm: true, token, scope: "family" }),
  );
}

test("sources are reusable; editing, unlinking attachments, and citation removal are undoable", async () => {
  const a = await person({ name: "Register subject", dob: "1980", place: "Pune" });
  const b = await person({ name: "Child", fatherPid: a.pid });
  const upload = new FormData();
  upload.set("file", new File(["entry 7"], "register.txt"));
  const { id: attachmentId } = await json<{ id: string }>(
    app.request(`/api/persons/${a.pid}/attachments`, { method: "POST", body: upload }),
    201,
  );
  const source = await addSource({ title: "Birth register", attachmentId });
  const birth = await cite(a.pid, { claim: "dob", claimValue: "1980", sourceId: source.id });
  const parent = await cite(b.pid, { claim: "fatherPid", claimValue: a.pid, sourceId: source.id });
  assert.equal(db().prepare("SELECT count(*) AS n FROM file_blob").get()?.n, 1);
  const beforeInvalid = (await history())[0].id;
  assert.equal((await call(pathFor(a.pid), "POST", { ...birth, claimValue: "1979" })).status, 409);
  assert.equal((await call(pathFor(b.pid), "POST", { ...birth })).status, 409);
  assert.equal((await call(`${pathFor(a.pid)}/${parent.id}`, "PUT", birth)).status, 404);
  assert.equal((await history())[0].id, beforeInvalid);

  await json(
    call(`/sources/${source.id}`, "PUT", {
      ...source,
      title: "City register",
      details: "Volume 1",
    }),
  );
  assert.equal((await sources()).find((s) => s.id === source.id)?.title, "City register");
  await json(
    call(`${pathFor(a.pid)}/${birth.id}`, "PUT", {
      ...birth,
      locator: "Entry 7",
      note: "Handwritten",
    }),
  );
  assert.equal((await citations(a.pid))[0].locator, "Entry 7");
  await json(call(`${pathFor(a.pid)}/${birth.id}`, "DELETE"));
  assert.deepEqual(await citations(a.pid), []);
  assert.equal((await citations(b.pid))[0].id, parent.id);
  await undoLast();
  assert.equal((await citations(a.pid))[0].note, "Handwritten");

  await json(call(`/attachments/${attachmentId}`, "DELETE"));
  assert.equal((await sources()).find((s) => s.id === source.id)?.attachmentId, null);
  assert.equal((await citations(b.pid))[0].sourceId, source.id);
  await undoLast();
  assert.equal((await sources()).find((s) => s.id === source.id)?.attachmentId, attachmentId);
  assert.equal(await (await call(`/attachments/${attachmentId}/file`)).text(), "entry 7");
  await json(call(`/sources/${source.id}`, "DELETE"));
  assert.deepEqual(await citations(a.pid), []);
  assert.deepEqual(await citations(b.pid), []);
  assert.equal((await call(`/attachments/${attachmentId}/file`)).status, 200);
  await undoLast();
  assert.equal((await citations(b.pid))[0].id, parent.id);
});

test("claim edits and person deletions remove only affected citations in the same history entry", async () => {
  const mother = await person({ name: "Parent to remove", dob: "1950" });
  const child = await person({
    name: "Cited child",
    motherPid: mother.pid,
    place: "Delhi",
    dob: "1985",
  });
  const s = await addSource({ title: "Birth certificate" });
  const link = await cite(child.pid, {
    claim: "motherPid",
    claimValue: mother.pid,
    sourceId: s.id,
  });
  const date = await cite(child.pid, { claim: "dob", claimValue: "1985", sourceId: s.id });
  const place = await cite(child.pid, { claim: "place", claimValue: "Delhi", sourceId: s.id });
  const parentDate = await cite(mother.pid, { claim: "dob", claimValue: "1950", sourceId: s.id });
  const childPath = `/persons/${child.pid}`;
  await json(call(childPath, "PUT", { dob: "1986", place: "Delhi" }));
  assert.deepEqual(
    (await citations(child.pid)).map((c) => c.id).sort(),
    [link.id, place.id].sort(),
  );
  await undoLast();
  assert.equal((await json<PersonView>(call(childPath))).dob, "1985");
  assert.ok((await citations(child.pid)).some((c) => c.id === date.id));

  await json(call(`/persons/${mother.pid}`, "DELETE"));
  assert.equal((await json<PersonView>(call(childPath))).motherPid, null);
  assert.equal((await citations(child.pid)).length, 2);
  assert.equal(db().prepare("SELECT 1 FROM citation WHERE id=?").get(parentDate.id), undefined);
  assert.ok((await sources()).some((item) => item.id === s.id));
  await undoLast();
  assert.equal((await citations(mother.pid))[0].id, parentDate.id);
  assert.ok((await citations(child.pid)).some((c) => c.id === link.id));
});

test("merge moves evidence for retained facts and rewritten parent identities, not rejected values", async () => {
  const kept = await person({ name: "Keep", dob: "1950", place: "Pune" });
  const duplicate = await person({ name: "Duplicate", dob: "1951", place: "Pune" });
  const child = await person({ name: "Child", fatherPid: duplicate.pid });
  const s = await addSource({ title: "Merged evidence" });
  const dropped = await cite(kept.pid, { claim: "dob", claimValue: "1950", sourceId: s.id });
  const keptPlace = await cite(kept.pid, { claim: "place", claimValue: "Pune", sourceId: s.id });
  const date = await cite(duplicate.pid, { claim: "dob", claimValue: "1951", sourceId: s.id });
  const samePlace = await cite(duplicate.pid, {
    claim: "place",
    claimValue: "Pune",
    sourceId: s.id,
  });
  const childLink = await cite(child.pid, {
    claim: "fatherPid",
    claimValue: duplicate.pid,
    sourceId: s.id,
  });
  const body = { targetPid: kept.pid, sourcePid: duplicate.pid, choices: { dob: "source" } };
  const { token } = await json<{ token: string }>(call("/merge/preview", "POST", body));
  await json(call("/merge", "POST", { ...body, token, confirm: true }));
  assert.deepEqual(
    (await citations(kept.pid)).map((c) => c.id).sort(),
    [keptPlace.id, samePlace.id, date.id].sort(),
  );
  assert.deepEqual((await citations(child.pid))[0], { ...childLink, claimValue: kept.pid });
  await undoLast();
  assert.ok((await citations(kept.pid)).some((c) => c.id === dropped.id));
  assert.ok((await citations(duplicate.pid)).some((c) => c.id === date.id));
  assert.deepEqual((await citations(child.pid))[0], childLink);
});

test("add/update unlinks changed claims; replacement clears evidence even for reused person IDs", async () => {
  const p = await person({ name: "Import subject", dob: "1990", place: "Pune" });
  const s = await addSource({ title: "Local evidence, never exported" });
  const date = await cite(p.pid, { claim: "dob", claimValue: "1990", sourceId: s.id });
  const place = await cite(p.pid, { claim: "place", claimValue: "Pune", sourceId: s.id });
  for (const format of ["csv", "gedcom", "xlsx", "xlsm"]) {
    const exported = await call(`/export?format=${format}`);
    assert.equal(exported.status, 200);
    if (format === "csv" || format === "gedcom")
      assert.doesNotMatch(await exported.text(), /Local evidence, never exported/);
  }
  async function apply(mode: "update" | "replace") {
    const transfer = (fields: Record<string, string>) => {
      const form = new FormData();
      form.set(
        "file",
        new File([`PID,Name,DOB,Place\n${p.pid},Import subject,1991,Pune\n`], "test.csv"),
      );
      form.set("mode", mode);
      for (const [key, value] of Object.entries(fields)) form.set(key, value);
      return app.request("/api/import", { method: "POST", body: form });
    };
    const { token } = await json<ImportPreview>(transfer({ preview: "true" }));
    assert.ok((await citations(p.pid)).some((c) => c.id === place.id));
    return json<ImportReport>(transfer({ token, confirm: "true" }));
  }
  const undo = (report: ImportReport) =>
    json(call("/import/undo", "POST", { historyId: report.historyId, token: report.undoToken }));
  const update = await apply("update");
  assert.deepEqual(await citations(p.pid), [place]);
  await undo(update);
  assert.ok((await citations(p.pid)).some((c) => c.id === date.id));
  const replacement = await apply("replace");
  assert.deepEqual(await sources(), []);
  assert.deepEqual(await citations(p.pid), []);
  await undo(replacement);
  assert.ok((await citations(p.pid)).some((c) => c.id === date.id));
  assert.ok((await sources()).some((item) => item.id === s.id));
});
