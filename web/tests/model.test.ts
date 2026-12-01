import assert from "node:assert/strict";
import { test } from "node:test";
import { fromRelationshipPath, computeLineage, type FlowModel } from "../src/canvas/model.ts";
import { studioUrl, relateUrl, readStudioView, readTreePreset } from "../src/lib/links.ts";

test("relationship paths orient parent edges consistently and mark endpoints", () => {
  const model = fromRelationshipPath(
    [
      { pid: "A", name: "Child", via: "start" },
      { pid: "B", name: "Parent", via: "father" },
      { pid: "C", name: "Sibling", via: "child" },
    ],
    "A",
    "C",
    new Map(),
  );
  assert.deepEqual(
    model.edges.map((e) => [e.source, e.target, e.kind]),
    [
      ["B", "A", "parent"],
      ["B", "C", "parent"],
    ],
  );
  assert.deepEqual(
    model.nodes.map((n) => n.role),
    ["endpoint-a", "path", "endpoint-b"],
  );
});

test("Tree preset links and former chart bookmarks resolve to active views", () => {
  assert.equal(
    studioUrl({ view: "tree", treePreset: "hourglass", focus: "P1" }),
    "/?view=tree&tree=hourglass&focus=P1",
  );
  for (const [legacy, view, preset] of [
    ["fan", "tree", "ancestors"],
    ["sunburst", "tree", "descendants"],
    ["clusters", "graph", "branches"],
  ]) {
    const params = new URLSearchParams({ view: legacy, focus: "P1" });
    assert.equal(readStudioView(params), view);
    assert.equal(readTreePreset(params), preset);
  }
});

test("lineage traversal terminates on cycles without including disconnected nodes", () => {
  const model: FlowModel = {
    nodes: [],
    edges: [
      { id: "ab", source: "A", target: "B", kind: "parent" },
      { id: "ba", source: "B", target: "A", kind: "parent" },
      { id: "bc", source: "B", target: "C", kind: "spouse" },
      { id: "de", source: "D", target: "E", kind: "parent" },
    ],
  };
  const result = computeLineage(model, "A");
  assert.deepEqual(result.nodes, new Set(["A", "B", "C"]));
  assert.deepEqual(result.edges, new Set(["ab", "ba", "bc"]));
});

test("studio and relationship URLs encode filters and keep zero-valued selections", () => {
  const url = new URL(
    studioUrl({ focus: "P1", side: "A & B", cluster: 0, generation: 0 }),
    "http://localhost",
  );
  assert.equal(url.searchParams.get("side"), "A & B");
  assert.equal(url.searchParams.get("cluster"), "0");
  assert.equal(url.searchParams.get("generation"), "0");
  assert.equal(relateUrl(), "/path");
  assert.equal(new URL(relateUrl("A&B", "C"), "http://localhost").searchParams.get("from"), "A&B");
});
