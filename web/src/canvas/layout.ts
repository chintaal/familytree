import dagre, { type EdgeLabel, type Graph, type GraphLabel, type NodeLabel } from "@dagrejs/dagre";
import type { Node, Edge } from "@xyflow/react";
import type { FlowModel, FNode } from "./model.ts";
import type { ColorBy } from "../lib/viewPrefs.ts";
import type { TreeBranchSpacing } from "../lib/treePresets.ts";

export type Dir = "TB" | "LR";
export interface TreeLayoutOptions {
  branchSpacing: TreeBranchSpacing;
  reverse?: boolean;
}
type LayoutGraph = Graph<GraphLabel, NodeLabel, EdgeLabel>;
const TREE_BRANCH_GAPS: Record<TreeBranchSpacing, number> = {
  compact: 0,
  separated: 0.4,
  wide: 0.9,
};

/** @deprecated use layoutFlow with explicit dimensions */
export const NODE_W = 252;
export const NODE_H = 104;

export interface PersonNodeData extends FNode {
  dir: Dir;
  nodeW: number;
  nodeH: number;
  showDates: boolean;
  showSubtitle: boolean;
  portraitUrl?: string;
  colorBy?: ColorBy;
  maxGeneration?: number;
  [key: string]: unknown;
}

/** Keep family generations aligned and reserve room for every partner card. */
function alignFamilyRows(
  model: FlowModel,
  graph: LayoutGraph,
  dir: Dir,
  crossStep: number,
  generationStep: number,
  branchGap: number,
  reverse: boolean,
) {
  const vertical = dir === "TB";
  const generation = new Map(model.nodes.map((n) => [n.id, n.gen ?? 0]));
  const branch = new Map(model.nodes.map((n) => [n.id, branchGap ? (n.treeBranch ?? null) : null]));
  const couples = new dagre.graphlib.Graph({ directed: false });
  for (const { id } of model.nodes) couples.setNode(id);
  for (const { source, target, kind } of model.edges) {
    if (
      kind === "spouse" &&
      generation.get(source) === generation.get(target) &&
      branch.get(source) === branch.get(target)
    )
      couples.setEdge(source, target);
  }
  const cross = (id: string) => (vertical ? graph.node(id).x : graph.node(id).y) ?? 0;
  type Lanes = Map<string | null, Map<number, string[][]>>;
  const older: Lanes = new Map();
  const younger: Lanes = new Map();
  for (const group of dagre.graphlib.alg.components(couples)) {
    group.sort((a, b) => cross(a) - cross(b));
    const gen = generation.get(group[0])!;
    const key = branch.get(group[0]) ?? null;
    const lanes = gen > 0 ? younger : older;
    const rows = lanes.get(key) ?? new Map<number, string[][]>();
    const row = rows.get(gen) ?? [];
    row.push(group);
    rows.set(gen, row);
    lanes.set(key, rows);
  }

  // Give each branch enough room for its widest generation, then center every
  // row within that fixed lane. Keep descendants centered under the focus.
  for (const lanes of [older, younger]) {
    const ordered = Array.from(lanes, ([key, rows]) => {
      const orderedRows = [...rows].sort(([a], [b]) => Math.abs(a) - Math.abs(b));
      const peopleByGen = orderedRows.map(
        ([gen, groups]) => [gen, groups.sort((a, b) => cross(a[0]) - cross(b[0])).flat()] as const,
      );
      const width = crossStep * Math.max(...peopleByGen.map(([, people]) => people.length));
      const nearest = peopleByGen[0][1];
      const order = nearest.reduce((sum, id) => sum + cross(id), 0) / nearest.length;
      return { key, peopleByGen, width, order };
    }).sort((a, b) => a.order - b.order);

    let width = 0;
    let focusCenter: number | undefined;
    const positions = ordered.map((lane) => {
      const center = width + lane.width / 2;
      if (lane.key === null) focusCenter = center;
      width += lane.width + branchGap;
      return { ...lane, center };
    });
    const origin = focusCenter ?? (width - branchGap) / 2;
    for (const { peopleByGen, center } of positions) {
      for (const [gen, people] of peopleByGen) {
        for (const [index, id] of people.entries()) {
          const across = center - origin + (index - (people.length - 1) / 2) * crossStep;
          const depth = gen * generationStep * (reverse ? -1 : 1);
          Object.assign(
            graph.node(id),
            vertical ? { x: across, y: depth } : { x: depth, y: across },
          );
        }
      }
    }
  }
}

/** Run dagre over the parent edges only, then emit React Flow nodes/edges. */
export function layoutFlow(
  model: FlowModel,
  dir: Dir,
  nodeW: number,
  nodeH: number,
  spacing = 1,
  showDates = true,
  showSubtitle = true,
  highlightPath = false,
  colorBy: ColorBy = "gender",
  maxGeneration = 8,
  treeLayout?: TreeLayoutOptions,
): { nodes: Node[]; edges: Edge[] } {
  const g: LayoutGraph = new dagre.graphlib.Graph();
  const nodesep = Math.round((dir === "TB" ? 28 : 22) * spacing);
  const ranksep = Math.round((dir === "TB" ? 78 : 120) * spacing);
  g.setGraph({ rankdir: dir, nodesep, ranksep, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of model.nodes) g.setNode(n.id, { width: nodeW, height: nodeH });
  for (const e of model.edges) {
    if (e.kind === "parent" && g.hasNode(e.source) && g.hasNode(e.target))
      g.setEdge(e.source, e.target);
  }

  dagre.layout(g);
  if (treeLayout) {
    const crossSize = dir === "TB" ? nodeW : nodeH;
    alignFamilyRows(
      model,
      g,
      dir,
      crossSize + nodesep,
      (dir === "TB" ? nodeH : nodeW) + ranksep,
      Math.round(crossSize * TREE_BRANCH_GAPS[treeLayout.branchSpacing]),
      treeLayout.reverse ?? false,
    );
  }

  const nodes: Node[] = model.nodes.map((n) => {
    const p = g.node(n.id);
    return {
      id: n.id,
      type: "person",
      ariaLabel: treeLayout ? n.name : undefined,
      position: { x: (p?.x ?? 0) - nodeW / 2, y: (p?.y ?? 0) - nodeH / 2 },
      data: {
        ...n,
        dir,
        nodeW,
        nodeH,
        showDates,
        showSubtitle,
        colorBy,
        maxGeneration,
      } as PersonNodeData,
    };
  });

  const edges: Edge[] = model.edges.map((e) => {
    const spouse = e.kind === "spouse";
    const onPath = highlightPath;
    const vertical = spouse ? treeLayout && dir === "LR" : dir === "TB";
    let { source, target } = e;
    // A spouse link is undirected. Use the handles facing each other.
    if (spouse && treeLayout) {
      const axis = vertical ? "y" : "x";
      if ((g.node(source)[axis] ?? 0) > (g.node(target)[axis] ?? 0))
        [source, target] = [target, source];
    } else if (treeLayout?.reverse) {
      // Ancestors spread outward from the focus. Use the handles on the facing
      // sides of the cards while the model retains parent-to-child direction.
      [source, target] = [target, source];
    }
    return {
      id: e.id,
      source,
      target,
      sourceHandle: vertical ? "bs" : "rs",
      targetHandle: vertical ? "tt" : "lt",
      type: spouse ? "straight" : "smoothstep",
      zIndex: spouse ? 0 : 1,
      label: e.label,
      labelStyle: { fill: "var(--color-text)", fontSize: 11, fontWeight: 600 },
      labelBgStyle: { fill: "var(--color-surface)", fillOpacity: 0.92 },
      labelBgPadding: [6, 4] as [number, number],
      labelBgBorderRadius: 6,
      style: spouse
        ? {
            stroke: onPath ? "var(--color-accent)" : "var(--color-accent)",
            strokeWidth: onPath ? 2.2 : 1.6,
            strokeDasharray: "5 4",
          }
        : {
            stroke: onPath ? "var(--color-primary)" : "var(--color-border-strong)",
            strokeWidth: onPath ? 2.4 : 1.6,
          },
      animated: onPath,
      data: { kind: e.kind },
    };
  });

  return { nodes, edges };
}
