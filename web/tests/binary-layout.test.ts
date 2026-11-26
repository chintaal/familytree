import assert from "node:assert/strict";
import { test } from "node:test";
import type { AncestorNode, TreeNode } from "@ft/shared";
import { layoutBinary, type BinaryLayoutOpts } from "../src/canvas/binaryLayout.ts";
import { fromAncestors, fromTree } from "../src/canvas/model.ts";

const base = {
  ancestorMode: false,
  dir: "TB",
  nodeW: 200,
  nodeH: 96,
  spacing: 1,
  branchGap: 1,
  treeArc: "180",
  showCouples: true,
  showDates: true,
  showSubtitle: false,
} satisfies Omit<BinaryLayoutOpts, "model">;

function descendant(pid: string, depth = 0, children: TreeNode[] = []): TreeNode {
  return {
    pid,
    name: pid,
    gender: "U",
    alive: true,
    dob: "2000",
    depth,
    spouse: null,
    children,
  };
}

test("a descendant who also appears as a partner keeps one complete node at lineage depth", () => {
  const root = descendant("Root", 0, [descendant("Child", 1, [descendant("Shared", 2)])]);
  root.children[0].spouse = { pid: "Shared", name: "Partner stub", gender: "U" };
  const model = fromTree(root, true);
  assert.deepEqual(
    model.nodes.map(({ id, gen, name, dob }) => ({ id, gen, name, dob })),
    [
      { id: "Root", gen: 0, name: "Root", dob: "2000" },
      { id: "Child", gen: 1, name: "Child", dob: "2000" },
      { id: "Shared", gen: 2, name: "Shared", dob: "2000" },
    ],
  );
  const { nodes, edges } = layoutBinary({ ...base, model });
  assert.ok(nodes[2].position.y > nodes[1].position.y);
  assert.equal(edges.filter((edge) => edge.type === "marriage").length, 1);
});

test("a shared ancestor is rendered once without losing either parent edge", () => {
  const ancestor = (pid: string, generation: number, father: AncestorNode | null = null) => ({
    ...descendant(pid),
    generation,
    father,
    mother: null,
  });
  const shared = ancestor("Shared", 2);
  const model = fromAncestors({
    ...ancestor("Self", 0, ancestor("Father", 1, shared)),
    mother: ancestor("Mother", 1, shared),
  });
  const { nodes, edges } = layoutBinary({ ...base, ancestorMode: true, dir: "LR", model });
  assert.equal(nodes.filter((node) => node.id === "Shared").length, 1);
  assert.deepEqual(
    edges.filter((edge) => edge.target === "Shared").map((edge) => edge.source),
    ["Father", "Mother"],
  );
  assert.equal(edges.filter((edge) => edge.type === "marriage").length, 1);
});

test("enhanced layout separates dense sibling branches and optional partner cards", () => {
  const root = descendant(
    "Root",
    0,
    Array.from({ length: 12 }, (_, i) => descendant(`Child${i}`, 1)),
  );
  root.spouse = { pid: "Partner1", name: "Partner 1", gender: "U" };
  const model = fromTree(root, true);
  model.nodes.push({ ...model.nodes.find((node) => node.id === "Partner1")!, id: "Partner2" });
  model.edges.push({ id: "sp2", kind: "spouse", source: "Root", target: "Partner2" });
  const { nodes } = layoutBinary({ ...base, model });
  const siblings = nodes
    .filter((node) => node.id.startsWith("Child"))
    .map((node) => node.position.x)
    .sort((a, b) => a - b);
  assert.equal(siblings.length, 12);
  assert.ok(siblings.slice(1).every((x, i) => x - siblings[i] >= base.nodeW));
  const x = (id: string) => nodes.find((node) => node.id === id)!.position.x;
  assert.ok(x("Partner2") - x("Partner1") >= base.nodeW);
  assert.equal(layoutBinary({ ...base, model, showCouples: false }).nodes.length, 13);
});
