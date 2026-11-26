import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

process.env.FT_DB_PATH = ":memory:";
const { createApp } = await import("../src/app.ts");
const { db } = await import("../src/db/db.ts");
const dist = mkdtempSync(join(tmpdir(), "familytree-static-"));
writeFileSync(join(dist, "index.html"), "<!doctype html><title>Test SPA</title>");
writeFileSync(join(dist, "asset.js"), "console.log('asset');");
const app = createApp(dist);

after(() => {
  db().close();
  rmSync(dist, { recursive: true, force: true });
});

test("static files and SPA deep links resolve independently of the working directory", async () => {
  for (const path of ["/", "/person/P0001"]) {
    const response = await app.request(path);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Test SPA/);
  }
  const response = await app.request("/asset.js");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type")!, /javascript/);
  assert.equal(await response.text(), "console.log('asset');");
});

test("unknown API routes return JSON 404 instead of the SPA", async () => {
  const response = await app.request("/api/unknown");
  assert.equal(response.status, 404);
  assert.match((await response.json()).error, /not found/i);
});

test("person mutations invalidate the derived graph and preserve the API contract", async () => {
  const post = (body: object) =>
    app.request("/api/persons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await post({ name: "" })).status, 400);
  const response = await post({ name: "Test Parent", gender: "M" });
  assert.equal(response.status, 201);
  const parent = await response.json();
  assert.equal(parent.generation, 0);
  const initial = await (await app.request("/api/meta")).json();
  const child = await (await post({ name: "Test Child", fatherPid: parent.pid })).json();
  assert.equal(child.generation, 1);
  assert.equal(child.clusterId, parent.clusterId);
  const updated = await (await app.request("/api/meta")).json();
  assert.ok(updated.dataVersion > initial.dataVersion);
  const graph = await (await app.request("/api/graph")).json();
  assert.equal(graph.nodes.length, 2);
  assert.equal(graph.edges.length, 1);
  assert.equal((await app.request(`/api/persons/${parent.pid}`, { method: "DELETE" })).status, 200);
  const remaining = await (await app.request(`/api/persons/${child.pid}`)).json();
  assert.equal(remaining.fatherPid, null);
  assert.equal(remaining.generation, 0);
});
