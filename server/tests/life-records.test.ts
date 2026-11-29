import assert from "node:assert/strict";
import { after, test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import type {
  CustomFieldKind,
  FieldDefinition,
  FieldValueRow,
  PersonView,
  MergePlan,
  PersonName,
  LifeEvent,
  FamilyLink,
  ResearchNote,
  ImportPreview,
  ImportReport,
  ChronologyEntry,
} from "@ft/shared";
import { eventDate } from "../src/services/event-dates.ts";

process.env.FT_DB_PATH = ":memory:";
const temp = mkdtempSync(join(tmpdir(), "ft-records-"));
process.env.FT_BACKUP_DIR = temp;
const { createApp } = await import("../src/app.ts");
const { db } = await import("../src/db/db.ts");
const { RECORD_TABLES, PHOTO_TABLES, validateBackup } = await import("../src/db/migrations.ts");
after(() => {
  db().close();
  rmSync(temp, { recursive: true, force: true });
});
const app = createApp();
const call = (path: string, method = "GET", body?: unknown) =>
  app.request("/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function json<T>(request: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await request;
  assert.equal(r.status, status, await r.clone().text());
  return r.json();
}
const get = <T>(path: string) => json<T>(call(path));
const post = <T>(path: string, body: unknown) => json<T>(call(path, "POST", body), 201);
const person = (name: string, more: Partial<PersonView> = {}) =>
  post<PersonView>("/persons", { name, ...more });
const def = (name: string, kind: CustomFieldKind, options: string[] = []) =>
  post<FieldDefinition>("/custom-fields", { name, kind, options });
const put = (pid: string, id: string, value: unknown, previous: unknown = null) =>
  call(`/persons/${pid}/custom-fields/${id}`, "PUT", { value, previous });
async function undo() {
  const [last] = await get<{ id: number }[]>("/history");
  const { token } = await get<{ token: string }>(`/history/${last.id}/preview`);
  return json(
    call(`/history/${last.id}/restore`, "POST", { confirm: true, token, scope: "family" }),
  );
}

test("catalog validates six kinds, case, option identity and stale values, preserving zero and no", async () => {
  const a = await person("Catalog case");
  const specs: [CustomFieldKind, unknown][] = [
    ["text", "0017"],
    ["longText", "First line\nदूसरी"],
    ["date", "1910-09"],
    ["number", 0],
    ["boolean", false],
    ["choice", null],
  ];
  for (const [kind, sample] of specs) {
    const d = await def("Test " + kind, kind, kind === "choice" ? ["Visited", "Recorded"] : []);
    const value = kind === "choice" ? d.options[1].id : sample;
    const r = await json<{ value: unknown }>(put(a.pid, d.id, value));
    assert.equal(r.value, value);
    assert.equal((await put(a.pid, d.id, value, null)).status, 409);
    const invalid =
      kind === "date"
        ? "1910-02-30"
        : kind === "choice"
          ? "Recorded"
          : kind === "number"
            ? "0"
            : kind === "boolean"
              ? "false"
              : {};
    const before = await get<unknown[]>("/history");
    assert.equal((await put(a.pid, d.id, invalid, value)).status, 400);
    assert.deepEqual(await get<unknown[]>("/history"), before);
    await json(put(a.pid, d.id, null, value));
    assert.ok(
      !(await get<FieldValueRow[]>("/custom-values")).some(
        (v) => v.pid === a.pid && v.fieldId === d.id,
      ),
    );
  }
  assert.equal(
    (await call("/custom-fields", "POST", { name: " Test text ", kind: "text" })).status,
    409,
  );
  assert.equal(
    (
      await call("/custom-fields", "POST", {
        name: "Ambiguous",
        kind: "choice",
        options: ["A", "a"],
      })
    ).status,
    400,
  );
});

test("custom values follow merge conflict choices, deletion, undo, backup, update and replacement", async () => {
  const a = await person("Kept archive"),
    b = await person("Duplicate archive");
  const f = await def("Archive box", "text"),
    number = await def("Volume", "number");
  await json(put(a.pid, f.id, "0017"));
  await json(put(b.pid, f.id, "0009"));
  await json(put(b.pid, number.id, 0));
  const merge = { targetPid: a.pid, sourcePid: b.pid };
  const plan = await json<MergePlan>(call("/merge/preview", "POST", merge));
  const conflict = plan.conflicts.find((c) => c.label === "Archive box")!;
  assert.deepEqual([conflict.target, conflict.source], ["0017", "0009"]);
  await json(
    call("/merge", "POST", {
      ...merge,
      choices: { [conflict.field]: "source" },
      token: plan.token,
      confirm: true,
    }),
  );
  const populated = () => get<FieldValueRow[]>("/custom-values");
  assert.ok(
    (await populated()).some((v) => v.pid === a.pid && v.fieldId === number.id && v.value === 0),
  );
  assert.ok(
    (await populated()).some((v) => v.pid === a.pid && v.fieldId === f.id && v.value === "0009"),
  );
  await undo();
  const saved = await populated();
  await json(call("/persons/" + a.pid, "DELETE"));
  assert.ok(!(await populated()).some((v) => v.pid === a.pid));
  await undo();
  assert.deepEqual(await populated(), saved);
  const { filename } = await json<{ filename: string }>(call("/backups", "POST"), 201);
  const backup = new DatabaseSync(join(temp, filename), { readOnly: true });
  try {
    validateBackup(backup);
    assert.equal(
      backup
        .prepare("SELECT scalar FROM person_field_value WHERE pid=? AND field_id=?")
        .get(a.pid, f.id)?.scalar,
      '"0017"',
    );
    assert.ok(backup.prepare("SELECT 1 FROM field_option").get());
  } finally {
    backup.close();
  }
  const transfer = (mode: string, token?: string) => {
    const data = new FormData();
    data.set("file", new File([`PID,Name\n${a.pid},New label\n`], "members.csv"));
    data.set("mode", mode);
    data.set(token ? "confirm" : "preview", "true");
    if (token) data.set("token", token);
    return app.request("/api/import", { method: "POST", body: data });
  };
  for (const mode of ["update", "replace"]) {
    const preview = await json<ImportPreview>(transfer(mode));
    const done = await json<ImportReport>(transfer(mode, preview.token));
    if (mode === "update") assert.deepEqual(await populated(), saved);
    else assert.deepEqual(await get("/custom-fields"), []);
    await json(call("/import/undo", "POST", { historyId: done.historyId, token: done.undoToken }));
    assert.deepEqual(await populated(), saved);
  }
});

test("event accounts preserve sources across preference changes, shared profiles, aliases and social links", async () => {
  const first = await person("Life subject"),
    second = await person("Other participant"),
    child = await person("Child of subject", { fatherPid: first.pid });
  const profile = (pid: string, group: string) => `/persons/${pid}/${group}`;
  const src = await post<{ id: string }>("/sources", { title: "Town register" });
  const ref = { sourceId: src.id, locator: "folio 8" };
  await post(profile(first.pid, "names"), { kind: "nickname", name: "समीर" });
  assert.equal(
    (await get<PersonView[]>("/persons?q=" + encodeURIComponent("समीर")))[0].pid,
    first.pid,
  );
  const path = profile(first.pid, "events");
  const one = {
    kind: "birth",
    title: "Birth according to interview",
    date: "about 1910",
    preferred: true,
    preferenceReason: "First-hand account",
    evidence: [ref],
  };
  const alt = {
    kind: "birth",
    title: "Register date",
    date: "1911",
    preferred: true,
    evidence: [{ ...ref, locator: "folio 9" }],
  };
  const firstEvent = await post<{ id: string }>(path, one);
  await post(path, alt);
  const events = await get<LifeEvent[]>(path);
  assert.equal(events.length, 2);
  assert.equal(events.filter((e) => e.preferred).length, 1);
  assert.deepEqual(events.find((e) => e.id === firstEvent.id)?.evidence, [ref]);
  const shared = await post<{ id: string }>(path, {
    title: "Relocation",
    kind: "migration",
    date: "before 1941",
    participants: [{ pid: second.pid, role: "travel companion" }],
    evidence: [ref],
  });
  const undated = await post<{ id: string }>(path, {
    title: "Move to the coast",
    kind: "residence",
  });
  assert.equal((await get<LifeEvent[]>(profile(second.pid, "events")))[0].id, shared.id);
  assert.equal((await call(profile(second.pid, "events") + "/" + shared.id, "DELETE")).status, 404);
  const line = await get<ChronologyEntry[]>("/chronology");
  assert.equal(line.filter((e) => e.id === shared.id).length, 1);
  assert.equal(line.find((e) => e.id === undated.id)?.sortDate, null);
  assert.equal(line.find((e) => e.id === shared.id)?.precision, "before");
  const link = { kind: "adoptive", parentPid: second.pid, childPid: child.pid, sourceId: src.id };
  await post(profile(child.pid, "family-links"), link);
  const parentLinks = await get<FamilyLink[]>(profile(child.pid, "family-links"));
  assert.equal(parentLinks[0].parentName, second.name);
  const ancestry = await get<PersonView>("/persons/" + child.pid);
  assert.equal(ancestry.fatherPid, first.pid);
  await post(profile(first.pid, "research"), {
    kind: "question",
    title: "Where was the register kept?",
    evidence: [ref],
  });
  assert.equal((await get<ResearchNote[]>(profile(first.pid, "research")))[0].status, "open");
  assert.equal((await get<{ id: string }[]>("/sources/" + src.id + "/uses")).length, 5);
  await json(call("/persons/" + first.pid, "DELETE"));
  assert.equal((await get<LifeEvent[]>(profile(second.pid, "events")))[0].pid, second.pid);
  await undo();
  assert.ok((await get<LifeEvent[]>(path)).some((e) => e.id === shared.id && e.pid === first.pid));
});

test("v2 snapshots restore empty v3/v4 tables; undo the restoration to recover local records", async () => {
  const p = await person("Historic state");
  await post("/persons/" + p.pid + "/names", { kind: "birth", name: "Historic alias" });
  await json(call("/persons/" + p.pid, "PUT", { comment: "Recent edit" }));
  const last = db()
    .prepare("SELECT id,snapshot FROM change_history ORDER BY id DESC LIMIT 1")
    .get()!;
  const parsed = JSON.parse(gunzipSync(last.snapshot as Uint8Array).toString());
  for (const table of [...RECORD_TABLES, ...PHOTO_TABLES]) delete parsed.data[table];
  db()
    .prepare("UPDATE change_history SET snapshot=? WHERE id=?")
    .run(gzipSync(JSON.stringify({ ...parsed, version: 2 })), last.id);
  await undo();
  assert.deepEqual(await get<PersonName[]>("/persons/" + p.pid + "/names"), []);
  await undo();
  assert.equal((await get<PersonName[]>("/persons/" + p.pid + "/names"))[0].name, "Historic alias");
});
test("date precision preserves uncertainty, range order and unknown expressions", () => {
  assert.deepEqual(eventDate("1904-02"), {
    from: "1904-02-01",
    to: "1904-02-29",
    precision: "month",
  });
  assert.equal(eventDate("BET 1901 AND 1905").to, "1905-12-31");
  assert.equal(eventDate("after 1902").from, "1902-12-31");
  assert.equal(eventDate("harvest season").precision, "unparsed");
  assert.equal(eventDate("").precision, "unknown");
});
