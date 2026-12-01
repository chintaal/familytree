import type {
  Gender,
  GraphData,
  TreeNode,
  AncestorNode,
  Person,
  RelationshipResult,
} from "@ft/shared";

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
  /** Tree branch head PID; null identifies the focus and their partners. */
  treeBranch?: string | null;
  role?: NodeRole;
  /** Absolute forest generation (0 = a root) — distinct from `gen`, which is
   * depth relative to the focused person in tree/pedigree views. */
  generation?: number;
  clusterId?: number;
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
      generation: n.generation,
      clusterId: n.clusterId,
    })),
    edges: g.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, kind: e.kind })),
  };
}

/** pid -> {generation, clusterId} lookup (api.personIndex) used to enrich models built
 * from payloads that don't carry cluster membership (TreeNode, AncestorNode, paths). */
export type PersonIndexMap = Map<string, { generation: number; clusterId: number }>;

export function enrichWithIndex(model: FlowModel, index: PersonIndexMap): FlowModel {
  return {
    ...model,
    nodes: model.nodes.map((n) => {
      const e = index.get(n.id);
      return e ? { ...n, generation: e.generation, clusterId: e.clusterId } : n;
    }),
  };
}

/** Descendant tree (api.tree) — flatten DFS into parent → child edges. */
export function fromTree(root: TreeNode, includeSpouses = false): FlowModel {
  const nodes = new Map<string, FNode>();
  const edges: FEdge[] = [];
  const spouseSeen = new Set<string>();

  const walk = (n: TreeNode) => {
    // A person may also have appeared as a partner. Keep one node and prefer
    // the complete record with its actual lineage depth and dates.
    nodes.set(n.pid, {
      id: n.pid,
      name: n.name,
      gender: n.gender,
      alive: n.alive,
      dob: n.dob,
      side: null,
      sub: n.spouse ? `⚭ ${n.spouse.name}` : n.pid,
      gen: n.depth,
    });
    if (includeSpouses && n.spouse && !nodes.has(n.spouse.pid)) {
      nodes.set(n.spouse.pid, {
        id: n.spouse.pid,
        name: n.spouse.name,
        gender: n.spouse.gender,
        alive: null,
        dob: null,
        side: null,
        sub: `⚭ ${n.name}`,
        gen: n.depth,
      });
    }
    if (includeSpouses && n.spouse) {
      const key = [n.pid, n.spouse.pid].sort().join("~");
      if (!spouseSeen.has(key)) {
        spouseSeen.add(key);
        edges.push({
          id: `sp:${key}`,
          source: n.pid,
          target: n.spouse.pid,
          kind: "spouse",
        });
      }
    }
    for (const c of n.children) {
      edges.push({ id: `${n.pid}-${c.pid}`, source: n.pid, target: c.pid, kind: "parent" });
      walk(c);
    }
  };
  walk(root);
  return { nodes: [...nodes.values()], edges };
}

/** Pedigree (api.ancestors) — flatten into self → parent edges. */
export function fromAncestors(root: AncestorNode): FlowModel {
  const nodes: FNode[] = [];
  const edges: FEdge[] = [];
  const seen = new Set<string>();
  const edgeIds = new Set<string>();
  const walk = (n: AncestorNode) => {
    if (seen.has(n.pid)) return;
    seen.add(n.pid);
    nodes.push({
      id: n.pid,
      name: n.name,
      gender: n.gender,
      alive: n.alive,
      dob: n.dob,
      side: null,
      sub: n.generation === 0 ? "self" : `gen +${n.generation}`,
      gen: n.generation,
    });
    for (const p of [n.father, n.mother]) {
      if (!p) continue;
      const id = `${n.pid}-${p.pid}`;
      if (!edgeIds.has(id)) {
        edges.push({ id, source: n.pid, target: p.pid, kind: "parent" });
        edgeIds.add(id);
      }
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
      role === "endpoint-a"
        ? "Person A"
        : role === "endpoint-b"
          ? "Person B"
          : (VIA_LABEL[step.via] ?? step.via);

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
      edges.push({
        id: `${curr.pid}-${prev.pid}`,
        source: curr.pid,
        target: prev.pid,
        kind: "parent",
        label,
      });
    } else if (via === "child") {
      edges.push({
        id: `${prev.pid}-${curr.pid}`,
        source: prev.pid,
        target: curr.pid,
        kind: "parent",
        label,
      });
    } else if (via === "spouse") {
      edges.push({
        id: `sp:${[prev.pid, curr.pid].sort().join("~")}`,
        source: prev.pid,
        target: curr.pid,
        kind: "spouse",
        label,
      });
    }
  }

  return { nodes, edges };
}

/**
 * Bloodline of a person within a model: transitive walk along parent edges in
 * both directions (ancestors + descendants), plus spouse edges touching the set.
 * Edge direction semantics (parent→child vs child→parent) don't matter — both
 * walks run, so either orientation lands in the same set.
 */
export function computeLineage(
  model: FlowModel,
  pid: string,
): { nodes: Set<string>; edges: Set<string> } {
  const up = new Map<string, FEdge[]>();
  const down = new Map<string, FEdge[]>();
  for (const e of model.edges) {
    if (e.kind !== "parent") continue;
    if (!down.has(e.source)) down.set(e.source, []);
    down.get(e.source)!.push(e);
    if (!up.has(e.target)) up.set(e.target, []);
    up.get(e.target)!.push(e);
  }

  const nodes = new Set<string>([pid]);
  const edges = new Set<string>();

  const walk = (start: string, adj: Map<string, FEdge[]>, next: (e: FEdge) => string) => {
    const stack = [start];
    const visited = new Set<string>([start]);
    while (stack.length) {
      const id = stack.pop()!;
      for (const e of adj.get(id) ?? []) {
        edges.add(e.id);
        const n = next(e);
        nodes.add(n);
        if (!visited.has(n)) {
          visited.add(n);
          stack.push(n);
        }
      }
    }
  };
  walk(pid, up, (e) => e.source);
  walk(pid, down, (e) => e.target);

  for (const e of model.edges) {
    if (e.kind !== "spouse") continue;
    if (nodes.has(e.source) || nodes.has(e.target)) {
      nodes.add(e.source);
      nodes.add(e.target);
      edges.add(e.id);
    }
  }

  return { nodes, edges };
}

/** Nodes/edges belonging to a computed relationship path, in the same {nodes,edges}
 * shape as computeLineage — lets FamilyCanvas dim everything outside the path using
 * the exact same mechanism it already uses for lineage highlighting. */
export function pathFocusSet(
  model: FlowModel,
  pathPids: string[],
): { nodes: Set<string>; edges: Set<string> } {
  const nodes = new Set(pathPids);
  const edges = new Set<string>();
  const pidSet = new Set(pathPids);
  for (let i = 0; i < pathPids.length - 1; i++) {
    const a = pathPids[i];
    const b = pathPids[i + 1];
    for (const e of model.edges) {
      if ((e.source === a && e.target === b) || (e.source === b && e.target === a)) edges.add(e.id);
    }
  }
  // also catch any edge directly connecting two path members even if not adjacent in the chain
  for (const e of model.edges) {
    if (pidSet.has(e.source) && pidSet.has(e.target)) edges.add(e.id);
  }
  return { nodes, edges };
}

/** Tag path members with endpoint-a / endpoint-b / path roles for card styling —
 * usable on any model (graph/tree/ancestors), not just fromRelationshipPath's own. */
export function applyPathRoles(
  model: FlowModel,
  pathPids: string[],
  aPid: string,
  bPid: string,
): FlowModel {
  const pidSet = new Set(pathPids);
  return {
    ...model,
    nodes: model.nodes.map((n) => {
      if (!pidSet.has(n.id)) return n;
      const role: NodeRole = n.id === aPid ? "endpoint-a" : n.id === bPid ? "endpoint-b" : "path";
      return { ...n, role };
    }),
  };
}

/** The turning point of an ancestor→descendant BFS path — the last node reached
 * while still walking up (father/mother) before the walk starts going back down
 * (child). Used to re-center tree/pedigree views on the common ancestor. */
export function findPeakPid(path: RelationshipResult["path"]): string | null {
  if (!path.length) return null;
  let peakIdx = 0;
  for (let i = 1; i < path.length; i++) {
    if (path[i].via === "father" || path[i].via === "mother") peakIdx = i;
    else if (path[i].via === "child") break;
  }
  return path[peakIdx]?.pid ?? null;
}

/** 1-hop neighborhood of a node (parents, children, spouses) — used for the
 * hover-to-highlight effect, a lighter touch than the full lineage walk. */
export function neighborhoodOf(
  model: FlowModel,
  pid: string,
): { nodes: Set<string>; edges: Set<string> } {
  const nodes = new Set<string>([pid]);
  const edges = new Set<string>();
  for (const e of model.edges) {
    if (e.source === pid || e.target === pid) {
      edges.add(e.id);
      nodes.add(e.source);
      nodes.add(e.target);
    }
  }
  return { nodes, edges };
}

export { genderHex } from "../lib/format.ts";
