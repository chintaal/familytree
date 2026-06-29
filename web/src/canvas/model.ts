import type { Gender, GraphData, TreeNode, AncestorNode, Person, RelationshipResult } from "@ft/shared";

export type NodeRole = "endpoint-a" | "endpoint-b" | "path";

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
  role?: NodeRole;
}

export interface FEdge {
  id: string;
  source: string;
  target: string;
  kind: "parent" | "spouse";
  label?: string;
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

const VIA_LABEL: Record<string, string> = {
  mother: "mother",
  father: "father",
  child: "child",
  spouse: "spouse",
  start: "start",
  self: "self",
};

/** Relationship path → a laid-out tree with highlighted endpoints. */
export function fromRelationshipPath(
  path: RelationshipResult["path"],
  fromPid: string,
  toPid: string,
  personMap: Map<string, Person>,
): FlowModel {
  if (!path.length) return { nodes: [], edges: [] };

  const nodes: FNode[] = [];
  const edges: FEdge[] = [];
  const seen = new Set<string>();

  for (const step of path) {
    if (seen.has(step.pid)) continue;
    seen.add(step.pid);
    const p = personMap.get(step.pid);
    const role: NodeRole | undefined =
      step.pid === fromPid ? "endpoint-a" : step.pid === toPid ? "endpoint-b" : "path";
    const sub =
      role === "endpoint-a" ? "Person A" : role === "endpoint-b" ? "Person B" : VIA_LABEL[step.via] ?? step.via;

    nodes.push({
      id: step.pid,
      name: step.name,
      gender: p?.gender ?? "U",
      alive: p?.alive ?? null,
      dob: p?.dob ?? null,
      side: p?.whoseSide ?? null,
      sub,
      role,
    });
  }

  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1];
    const curr = path[i];
    const via = curr.via;
    const label = VIA_LABEL[via] ?? via;

    if (via === "mother" || via === "father") {
      edges.push({ id: `${curr.pid}-${prev.pid}`, source: curr.pid, target: prev.pid, kind: "parent", label });
    } else if (via === "child") {
      edges.push({ id: `${prev.pid}-${curr.pid}`, source: prev.pid, target: curr.pid, kind: "parent", label });
    } else if (via === "spouse") {
      edges.push({ id: `sp:${[prev.pid, curr.pid].sort().join("~")}`, source: prev.pid, target: curr.pid, kind: "spouse", label });
    }
  }

  return { nodes, edges };
}

export { genderHex } from "../lib/format.ts";
