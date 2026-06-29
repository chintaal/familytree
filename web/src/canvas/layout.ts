import dagre from "@dagrejs/dagre";
import type { Node, Edge } from "@xyflow/react";
import type { FlowModel, FNode } from "./model.ts";

export type Dir = "TB" | "LR";

export const NODE_W = 200;
export const NODE_H = 66;

export interface PersonNodeData extends FNode {
  dir: Dir;
  [key: string]: unknown;
}

/** Run dagre over the parent edges only, then emit React Flow nodes/edges. */
export function layoutFlow(model: FlowModel, dir: Dir): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: dir, nodesep: dir === "TB" ? 28 : 22, ranksep: dir === "TB" ? 78 : 120, marginx: 40, marginy: 40 });
  g.setDefaultEdgeLabel(() => ({}));

  for (const n of model.nodes) g.setNode(n.id, { width: NODE_W, height: NODE_H });
  // only parent edges drive ranking; spouse links float
  for (const e of model.edges) {
    if (e.kind === "parent" && g.hasNode(e.source) && g.hasNode(e.target)) g.setEdge(e.source, e.target);
  }

  dagre.layout(g);

  const nodes: Node[] = model.nodes.map((n) => {
    const p = g.node(n.id);
    return {
      id: n.id,
      type: "person",
      position: { x: (p?.x ?? 0) - NODE_W / 2, y: (p?.y ?? 0) - NODE_H / 2 },
      data: { ...n, dir } as PersonNodeData,
    };
  });

  const edges: Edge[] = model.edges.map((e) => {
    const spouse = e.kind === "spouse";
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: spouse ? "rs" : dir === "TB" ? "bs" : "rs",
      targetHandle: spouse ? "lt" : dir === "TB" ? "tt" : "lt",
      type: spouse ? "straight" : "smoothstep",
      zIndex: spouse ? 0 : 1,
      style: spouse
        ? { stroke: "var(--color-accent)", strokeWidth: 1.6, strokeDasharray: "5 4" }
        : { stroke: "var(--color-border-strong)", strokeWidth: 1.6 },
      data: { kind: e.kind },
    };
  });

  return { nodes, edges };
}
