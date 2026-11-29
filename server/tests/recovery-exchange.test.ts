import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as XLSX from "xlsx";
import type { RestorePreview, PrivateCopyPreview, ImportPreview, ImportColumns } from "@ft/shared";

process.env.FT_DB_PATH = ":memory:";
const { createApp } = await import("../src/app.ts");
const { db, getPerson } = await import("../src/db/db.ts");
const { parseCsv } = await import("../src/excel/csv.ts");
const app = createApp();
after(() => db().close());
const call = (path: string, method = "GET", data?: unknown) =>
  app.request("/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const result = await res;
  assert.equal(result.status, status, await result.clone().text());
  return result.json();
}
const create = (name: string, extra: object = {}) =>
  json<{ pid: string }>(call("/persons", "POST", { name, ...extra }), 201);
const history = () => json<{ id: number }[]>(call("/history"));
const preview = (id: number) => json<RestorePreview>(call(`/history/${id}/preview`));
const restore = (id: number, token: string, scope: "family" | "person") =>
  call(`/history/${id}/restore`, "POST", { token, scope, confirm: true });
test("review both restore scopes, protect later edits, reject stale and conflicting commands", async () => {
  const a = await create("Original"),
    b = await create("Unrelated");
  await json(call(`/persons/${a.pid}`, "PUT", { name: "Edited" }));
  const [{ id }] = await history();
  const initial = await preview(id);
  assert.deepEqual(initial.personUndo, {
    pid: a.pid,
    fields: [{ label: "Name", current: "Edited", previous: "Original" }],
  });
  await json(call(`/persons/${b.pid}`, "PUT", { comment: "Keep this change" }));
  assert.equal((await restore(id, initial.token, "person")).status, 409);
  const review = await preview(id);
  assert.deepEqual(review.tables, [{ table: "person", add: 0, remove: 0, change: 2 }]);
  assert.deepEqual(
    review.people.map((person) => person.fields),
    [
      [{ label: "Name", current: "Edited", restored: "Original" }],
      [{ label: "Comment", current: "Keep this change", restored: "Unrecorded" }],
    ],
  );
  await json(restore(id, review.token, "person"));
  assert.equal(getPerson(a.pid)?.name, "Original");
  assert.equal(getPerson(b.pid)?.comment, "Keep this change");
  const conflict = await preview(id);
  assert.equal(conflict.personUndo, null);
  assert.equal((await restore(id, conflict.token, "person")).status, 400);
  const [undo] = await history();
  const latest = await preview(undo.id);
  await json(restore(undo.id, latest.token, "family"));
  assert.equal(getPerson(a.pid)?.name, "Edited");
  assert.equal((await call(`/history/${id}/restore`, "POST", { confirm: true })).status, 400);
});
test("private projection preserves only deceased names and birth years in actual CSV bytes", async () => {
  await create("Living secret", { alive: true, dob: "2000", comment: "secret comment" });
  await create("Unknown secret");
  const record = await create("Deceased, family", {
    alive: false,
    dob: "1903-04-05",
    place: "secret coordinates",
    comment: "secret filename.pdf",
  });
  await json(
    call("/places", "PUT", {
      place: "secret coordinates",
      latitude: 12.34123,
      longitude: 56.78987,
    }),
  );
  const field = await json<{ id: string }>(
    call("/custom-fields", "POST", { name: "Private fact", kind: "text", options: [] }),
    201,
  );
  await json(
    call(`/persons/${record.pid}/custom-fields/${field.id}`, "PUT", {
      value: "concealed register code",
      previous: null,
    }),
  );
  const upload = new FormData();
  const picture = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/FnsAAAAASUVORK5CYII=",
    "base64",
  );
  upload.set("file", new File([picture], "unpublished-portrait.png", { type: "image/png" }));
  const photo = await json<{ id: string }>(
    app.request(`/api/persons/${record.pid}/attachments`, { method: "POST", body: upload }),
    201,
  );
  await json(
    call(`/photos/${photo.id}/tags`, "POST", {
      pid: null,
      name: "secret subject tag",
      status: "unidentified",
      rect: null,
    }),
    201,
  );
  const reviewed = await json<PrivateCopyPreview>(call("/private-copy/preview"));
  assert.deepEqual(reviewed.rows, [{ name: "Deceased, family", birthYear: "1903" }]);
  assert.ok(reviewed.excluded >= 2);
  assert.ok(reviewed.omitted.includes("Photographs, tags, filenames and embedded metadata"));
  const path = `/private-copy/download?token=${reviewed.token}`;
  const result = await call(path);
  assert.equal(result.status, 200);
  const bytes = new Uint8Array(await result.arrayBuffer());
  assert.deepEqual(parseCsv(bytes), [
    ["Name", "Birth year"],
    ["Deceased, family", "1903"],
  ]);
  assert.doesNotMatch(
    new TextDecoder().decode(bytes),
    new RegExp(
      `Living secret|Unknown secret|coordinates|12.34123|secret filename|unpublished-portrait|secret subject tag|concealed register code|04-05|${record.pid}`,
    ),
  );
  await json(call(`/persons/${record.pid}`, "PUT", { alive: true }));
  assert.equal((await call(path)).status, 409);
});
test("CSV and XLSX map arbitrary headers through read-only review; reassignment invalidates confirmation", async () => {
  for (const format of ["csv", "xlsx"]) {
    const rows = [
      ["Local code", "Recorded as", "Town now", "Attachments"],
      ["MAPPED_" + format, "Anita", "Surat", "omit-me"],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Data");
    const bytes =
      format === "csv"
        ? rows.map((row) => row.join(",")).join("\r\n")
        : XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const file = new File([bytes], `mapped.${format}`);
    const post = (path: string, fields: Record<string, string> = {}) => {
      const data = new FormData();
      data.set("file", file);
      for (const [key, value] of Object.entries(fields)) data.set(key, value);
      return app.request("/api" + path, { method: "POST", body: data });
    };
    const columns = await json<ImportColumns>(post("/import/columns"));
    assert.deepEqual(
      columns.columns.map((col) => col.label),
      rows[0],
    );
    const mapping = JSON.stringify(["pid", "name", "place", null]);
    const options = { mode: "update", mapping };
    const plan = await json<ImportPreview>(post("/import", { ...options, preview: "true" }));
    assert.deepEqual(plan.report.updates?.added, ["MAPPED_" + format]);
    assert.equal(getPerson("MAPPED_" + format), null);
    assert.equal(
      (
        await post("/import", {
          mode: "update",
          mapping: JSON.stringify(["pid", "name", "comment", null]),
          token: plan.token,
          confirm: "true",
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await post("/import", {
          mode: "update",
          mapping: JSON.stringify(["pid", "name", "name", null]),
          preview: "true",
        })
      ).status,
      400,
    );
    assert.equal(
      (await post("/import", { mode: "replace", mapping, preview: "true" })).status,
      400,
    );
    await json(post("/import", { ...options, confirm: "true", token: plan.token }));
    assert.equal(getPerson("MAPPED_" + format)?.place, "Surat");
    assert.equal(getPerson("MAPPED_" + format)?.comment, null);
  }
});
