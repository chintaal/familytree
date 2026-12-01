import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";

const directory = mkdtempSync(join(tmpdir(), "ft-features-"));
process.env.FT_DB_PATH = ":memory:";
process.env.FT_BACKUP_DIR = directory;
const { createApp } = await import("../src/app.ts");
const { db, getPerson } = await import("../src/db/db.ts");
const app = createApp();
after(() => {
  db().close();
  rmSync(directory, { recursive: true, force: true });
});
const call = (path: string, method = "GET", body?: unknown) =>
  app.request(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
async function create(body: object) {
  const r = await call("/persons", "POST", body);
  assert.equal(r.status, 201, await r.clone().text());
  return r.json();
}
async function read(path: string) {
  const r = await call(path);
  assert.equal(r.status, 200, await r.clone().text());
  return r.json();
}

async function restore(id: number) {
  const { token } = await read(`/history/${id}/preview`);
  return call(`/history/${id}/restore`, "POST", { confirm: true, token, scope: "family" });
}

test("person edits prevent missing refs, self links, invalid dates and ancestry cycles without adding history", async () => {
  const a = await create({ name: "Parent" }),
    b = await create({ name: "Child", fatherPid: a.pid });
  const before = (await read("/history")).length;
  for (const patch of [
    { fatherPid: "missing" },
    { spousePid: a.pid },
    { fatherPid: b.pid },
    { dob: "2026-02-30" },
    { name: "  " },
  ]) {
    assert.equal((await call(`/persons/${a.pid}`, "PUT", patch)).status, 400);
  }
  assert.equal((await read("/history")).length, before);
  assert.equal(getPerson(a.pid)!.fatherPid, null);
  const history = await read("/history");
  assert.equal((await restore(history[0].id)).status, 200);
  assert.equal(getPerson(b.pid), null);
  const restoreEntry = (await read("/history"))[0];
  await restore(restoreEntry.id);
  assert.equal(getPerson(b.pid)!.fatherPid, a.pid);
});

test("reviewed profile edits preserve unrelated writes and reject conflicts without adding history", async () => {
  const person = await create({ name: "Concurrent profile", place: "Original place" });
  const path = `/persons/${person.pid}`;
  const patch = (changes: object, previous: object) => call(path, "PATCH", { changes, previous });

  assert.equal((await call(path, "PUT", { place: "Elsewhere" })).status, 200);
  const edit = { comment: "Saved from the first editor", alive: false };
  const previous = { comment: null, alive: null };
  const saved = await patch(edit, previous);
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).place, "Elsewhere");
  const historyCount = (await read("/history")).length;

  assert.equal((await patch(edit, previous)).status, 200);
  assert.equal(
    (await patch({ place: "Old draft", alive: true }, { place: "Original place", alive: false }))
      .status,
    409,
  );
  assert.equal((await patch({ alive: true }, {})).status, 400);
  assert.equal((await read(path)).alive, false);
  assert.equal((await read("/history")).length, historyCount);
});

test("an update whose body arrives after a deletion returns 404", async () => {
  const person = await create({ name: "Delete during update" });
  const path = `/persons/${person.pid}`;
  let body!: ReadableStreamDefaultController<Uint8Array>;
  const update = app.request(
    new Request(`http://localhost/api${path}`, {
      method: "PUT",
      body: new ReadableStream<Uint8Array>({
        start: (controller) => {
          body = controller;
        },
      }),
      duplex: "half",
    } as RequestInit),
  );
  assert.equal((await call(path, "DELETE")).status, 200);
  body.enqueue(new TextEncoder().encode(JSON.stringify({ name: "Stale edit" })));
  body.close();
  assert.equal((await update).status, 404);
});

test("multiple marriages participate in graph paths and deletion clears primary links", async () => {
  const a = await create({ name: "Partner A" }),
    b = await create({ name: "Partner B" }),
    c = await create({ name: "Partner C" });
  let r = await call("/marriages", "POST", {
    partnerA: a.pid,
    partnerB: b.pid,
    isPrimary: true,
    date: "2000",
    place: "Delhi",
    status: "married",
  });
  assert.equal(r.status, 200);
  const first = await r.json();
  r = await call("/marriages", "POST", { partnerA: a.pid, partnerB: c.pid, isPrimary: false });
  assert.equal(r.status, 200);
  assert.equal((await read(`/relationship?from=${c.pid}&to=${a.pid}`)).label, "spouse");
  assert.equal((await read(`/persons/${a.pid}/relatives`)).spouses.length, 2);
  const graph = await read("/graph");
  assert.ok(
    graph.edges.some(
      (e: { source: string; target: string }) =>
        [e.source, e.target].includes(c.pid) && [e.source, e.target].includes(a.pid),
    ),
  );
  await call(`/marriages/${first.id}`, "DELETE");
  assert.equal(getPerson(a.pid)!.spousePid, null);
  assert.equal(getPerson(b.pid)!.spousePid, null);
  assert.equal((await read(`/persons/${a.pid}/relatives`)).spouses.length, 1);
});

test("attachments keep bytes, captions and history through deletion and restoration", async () => {
  const p = await create({ name: "Photo subject" });
  const data = new FormData();
  data.set(
    "file",
    new File(
      [
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a30sAAAAASUVORK5CYII=",
          "base64",
        ),
      ],
      "portrait.png",
    ),
  );
  data.set("caption", "Family portrait");
  const response = await app.request(`/api/persons/${p.pid}/attachments`, {
    method: "POST",
    body: data,
  });
  assert.equal(response.status, 201, await response.clone().text());
  const attachment = await response.json();
  const file = await call(`/attachments/${attachment.id}/file?inline=1`);
  assert.equal(file.headers.get("content-type"), "image/png");
  assert.equal((await file.arrayBuffer()).byteLength, 68);
  await call(`/attachments/${attachment.id}`, "PATCH", { caption: "Updated source" });
  assert.equal((await read(`/persons/${p.pid}/attachments`))[0].caption, "Updated source");
  await call(`/persons/${p.pid}`, "DELETE");
  assert.equal((await call(`/attachments/${attachment.id}/file`)).status, 404);
  const entry = (await read("/history"))[0];
  await restore(entry.id);
  assert.equal((await call(`/attachments/${attachment.id}/file`)).status, 200);
  const bad = new FormData();
  bad.set("file", new File(["<script>alert(1)</script>"], "attack.svg"));
  assert.equal(
    (await app.request(`/api/persons/${p.pid}/attachments`, { method: "POST", body: bad })).status,
    400,
  );
});

test("merge preview preserves data, merge moves all references and restoring reverses it", async () => {
  const a = await create({ name: "Same Person", place: "Pune" }),
    b = await create({ name: "Same Person", dob: "1950" }),
    child = await create({ name: "Merge Child", fatherPid: b.pid });
  const preview = await call("/merge/preview", "POST", { targetPid: a.pid, sourcePid: b.pid });
  assert.equal(preview.status, 200);
  const plan = await preview.json();
  assert.equal(plan.merged.dob, "1950");
  assert.ok(getPerson(b.pid));
  assert.equal(
    (
      await call("/merge", "POST", {
        targetPid: a.pid,
        sourcePid: b.pid,
        token: plan.token,
        confirm: true,
      })
    ).status,
    200,
  );
  assert.equal(getPerson(b.pid), null);
  assert.equal(getPerson(a.pid)!.dob, "1950");
  assert.equal(getPerson(child.pid)!.fatherPid, a.pid);
  const entry = (await read("/history"))[0];
  await restore(entry.id);
  assert.ok(getPerson(b.pid));
  assert.equal(getPerson(child.pid)!.fatherPid, b.pid);
  assert.equal(
    (await call("/merge/preview", "POST", { targetPid: b.pid, sourcePid: child.pid })).status,
    400,
  );
});

test("timeline respects partial dates, birthday leap-year rules, local places and full backup integrity", async () => {
  const leap = await create({
    name: "Leap Birthday",
    dob: "2000-02-29",
    alive: true,
    place: "Bengaluru",
  });
  await create({ name: "Year only", dob: "1980" });
  await create({ name: "Not living", dob: "2001-02-28", alive: false });
  assert.equal(
    (await read("/timeline")).find((p: { pid: string }) => p.pid === leap.pid).year,
    2000,
  );
  const next = await read("/birthdays?on=2025-02-28&days=1");
  assert.equal(next.length, 1);
  assert.equal(next[0].age, 25);
  assert.equal(next[0].date, "2025-02-28");
  assert.equal((await read("/birthdays?on=2024-02-28&days=2"))[0].date, "2024-02-29");
  assert.equal(
    (await call("/places", "PUT", { place: "Bengaluru", latitude: 12.97, longitude: 77.59 }))
      .status,
    200,
  );
  assert.equal(
    (await read("/places")).find((p: { place: string }) => p.place === "Bengaluru").latitude,
    12.97,
  );
  assert.equal(
    (await call("/places", "PUT", { place: "Bad", latitude: 91, longitude: 0 })).status,
    400,
  );
  const result = await call("/backups", "POST");
  assert.equal(result.status, 201);
  const backup = await result.json();
  const saved = new DatabaseSync(join(directory, backup.filename), { readOnly: true });
  assert.equal(saved.prepare("PRAGMA integrity_check").get()!.integrity_check, "ok");
  assert.ok(saved.prepare("SELECT * FROM person WHERE pid=?").get(leap.pid));
  saved.close();
});

test("origin and host protections reject cross-site writes and API misses stay JSON", async () => {
  assert.equal((await app.request("http://attacker.invalid/api/health")).status, 403);
  assert.equal(
    (
      await app.request("/api/persons", {
        method: "POST",
        headers: { Origin: "https://attacker.invalid", "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Cross-site" }),
      })
    ).status,
    403,
  );
  assert.equal((await app.request("/api/nope")).status, 404);
});

test("stale merge previews are rejected and primary selection retains historical partner details", async () => {
  const a = await create({ name: "Keep" }),
    b = await create({ name: "Duplicate" }),
    old = await create({ name: "Old partner" }),
    next = await create({ name: "New partner" });
  const first = await call("/marriages", "POST", {
    partnerA: a.pid,
    partnerB: old.pid,
    isPrimary: true,
    date: "1990",
    status: "divorced",
  });
  assert.equal(first.status, 200);
  const preview = await (
    await call("/merge/preview", "POST", { targetPid: a.pid, sourcePid: b.pid })
  ).json();
  await call(`/persons/${next.pid}`, "PUT", { place: "Chennai" });
  assert.equal(
    (
      await call("/merge", "POST", {
        targetPid: a.pid,
        sourcePid: b.pid,
        token: preview.token,
        confirm: true,
      })
    ).status,
    409,
  );
  assert.ok(getPerson(b.pid));
  await call(`/persons/${a.pid}`, "PUT", { spousePid: next.pid });
  const marriages = await read("/marriages");
  const oldLink = marriages.find(
    (m: { partnerA: string; partnerB: string }) =>
      [m.partnerA, m.partnerB].includes(a.pid) && [m.partnerA, m.partnerB].includes(old.pid),
  );
  assert.equal(oldLink.date, "1990");
  assert.equal(oldLink.status, "divorced");
  assert.equal(oldLink.isPrimary, false);
  assert.equal(getPerson(old.pid)!.spousePid, null);
  assert.equal(getPerson(a.pid)!.spousePid, next.pid);
});
