import type { Gender, GraphData, TreeNode, AncestorNode } from "@ft/shared";

/** Normalized node/edge model that every view feeds into the canvas. */
export interface FNode {
  id: string;
  name: string;
  gender: Gender;
  alive: boolean | null;
  dob: string | null;
  side: string | null;
  sub: string | null;
  gen?: number;
}

export interface FEdge {
  id: string;
  source: string;
  target: string;
  kind: "parent" | "spouse";
}

export interface FlowModel {
  nodes: FNode[];
  edges: FEdge[];
}

/** Branch graph (api.graph) — already node/edge shaped. */
export function fromGraph(g: GraphData): FlowModel {
  return {
    nodes: g.nodes.map((n) => ({
      id: n.id,
      name: n.label,
      gender: n.gender,
      alive: n.alive,
      dob: n.dob ?? null,
      side: n.side,
      sub: n.id,
    })),
    edges: g.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, kind: e.kind })),
  };
}

/** Descendant tree (api.tree) — flatten DFS into parent → child edges. */
export function fromTree(root: TreeNode): FlowModel {
  const nodes: FNode[] = [];
  const edges: FEdge[] = [];
  const walk = (n: TreeNode) => {
    nodes.push({
      id: n.pid,
      name: n.name,
      gender: n.gender,
      alive: n.alive,
      dob: n.dob,
      side: null,
      sub: n.spouse ? `⚭ ${n.spouse.name}` : n.pid,
      gen: n.depth,
    });
    for (const c of n.children) {
      edges.push({ id: `${n.pid}-${c.pid}`, source: n.pid, target: c.pid, kind: "parent" });
      walk(c);
    }
  };
  walk(root);
  return { nodes, edges };
}

/** Pedigree (api.ancestors) — flatten into self → parent edges. */
export function fromAncestors(root: AncestorNode): FlowModel {
  const nodes: FNode[] = [];
  const edges: FEdge[] = [];
  const walk = (n: AncestorNode) => {
    nodes.push({
      id: n.pid,
      name: n.name,
      gender: n.gender,
      alive: null,
      dob: n.dob,
      side: null,
      sub: n.generation === 0 ? "self" : `gen +${n.generation}`,
      gen: n.generation,
    });
    for (const p of [n.father, n.mother]) {
      if (!p) continue;
      edges.push({ id: `${n.pid}-${p.pid}`, source: n.pid, target: p.pid, kind: "parent" });
      walk(p);
    }
  };
  walk(root);
  return { nodes, edges };
}

export { genderHex } from "../lib/format.ts";
