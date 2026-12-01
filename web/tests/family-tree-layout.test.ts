import assert from "node:assert/strict";
import { test } from "node:test";
import { buildFamilyTree } from "../src/canvas/familyTree.ts";
import { layoutFlow } from "../src/canvas/layout.ts";
import type { FEdge, FlowModel } from "../src/canvas/model.ts";
import { TREE_PRESETS, type TreeBranchSpacing } from "../src/lib/treePresets.ts";

const links = [
  ["Grandparent", "Root", "parent"],
  ["Grandparent", "Uncle", "parent"],
  ["Root", "Viswanath", "parent"],
  ["Root", "Other child", "parent"],
  ["Viswanath", "Partner", "spouse"],
  ["Viswanath", "Grandchild 1", "parent"],
  ["Partner", "Grandchild 2", "parent"],
  ["Other child", "Other grandchild", "parent"],
] satisfies [string, string, FEdge["kind"]][];
const graph: FlowModel = {
  nodes: [...new Set(links.flatMap(([source, target]) => [source, target]))].map((id) => ({
    id,
    name: id,
    gender: "U",
    alive: null,
    dob: null,
    side: null,
    sub: null,
  })),
  edges: links.map(([source, target, kind]) => ({
    id: `${source}-${target}`,
    source,
    target,
    kind,
  })),
};
const model = buildFamilyTree(graph, "Root", {
  ancestorDepth: 2,
  descendantDepth: 2,
  showCollateral: true,
  showSpouses: true,
  showSpouseBranches: true,
});

test("branch heads take descendants and their partners into the same branch", () => {
  const branch = (id: string) => model.nodes.find((node) => node.id === id)?.treeBranch;
  for (const id of ["Viswanath", "Partner", "Grandchild 1"]) assert.equal(branch(id), "Viswanath");
  assert.equal(branch("Other grandchild"), "Other child");
  assert.equal(branch("Uncle"), "Uncle");
  assert.equal(branch("Grandparent"), "Grandparent");
  // Showing a partner card alone does not expand that partner's family.
  assert.equal(branch("Grandchild 2"), undefined);
});

test("separated and wide give each branch a lane across generations in both directions", () => {
  for (const dir of ["TB", "LR"] as const) {
    const axis = dir === "TB" ? "x" : "y";
    function measure(preset: TreeBranchSpacing) {
      const { nodes, edges } = layoutFlow(model, dir, 200, 100, 1, true, true, false, "gender", 8, {
        branchSpacing: preset,
      });
      const cross = (id: string) => nodes.find((node) => node.id === id)!.position[axis];
      const family = ["Viswanath", "Partner", "Grandchild 1"].map(cross);
      const other = ["Other child", "Other grandchild"].map(cross);
      const gap = Math.max(
        Math.min(...other) - Math.max(...family),
        Math.min(...family) - Math.max(...other),
      );
      assert.equal(edges.length, model.edges.length);
      return { cross, gap };
    }
    const compact = measure("compact");
    const separated = measure("separated");
    const wide = measure("wide");
    const cardSize = dir === "TB" ? 200 : 100;
    assert.ok(separated.gap >= cardSize + Math.round(cardSize * 0.4));
    assert.ok(separated.gap > compact.gap);
    assert.ok(wide.gap > separated.gap);
    assert.equal(separated.cross("Other child"), separated.cross("Other grandchild"));
    assert.equal(
      separated.cross("Grandchild 1"),
      (separated.cross("Viswanath") + separated.cross("Partner")) / 2,
    );
  }
});

test("Hourglass puts the focus between generations and Ancestors traces outward from the focus", () => {
  for (const preset of ["hourglass", "ancestors"] as const) {
    const settings = TREE_PRESETS[preset].defaults;
    const tree = buildFamilyTree(graph, "Root", settings);
    const { nodes, edges } = layoutFlow(
      tree,
      settings.direction,
      200,
      100,
      1,
      true,
      true,
      false,
      "gender",
      8,
      { branchSpacing: settings.branchSpacing, reverse: preset === "ancestors" },
    );
    const x = (id: string) => nodes.find((node) => node.id === id)?.position.x;
    assert.equal(x("Uncle"), undefined);
    if (preset === "hourglass") {
      assert.ok(x("Grandparent")! < x("Root")!);
      assert.ok(x("Root")! < x("Viswanath")!);
    } else {
      assert.ok(x("Root")! < x("Grandparent")!);
      assert.equal(x("Viswanath"), undefined);
      assert.ok(edges.some((edge) => edge.source === "Root" && edge.target === "Grandparent"));
    }
  }
});
