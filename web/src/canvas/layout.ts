import dagre from "@dagrejs/dagre";
import type { Node, Edge } from "@xyflow/react";
import type { FlowModel, FNode } from "./model.ts";
import type { ColorBy } from "../lib/viewPrefs.ts";

export type Dir = "TB" | "LR";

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
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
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

  const nodes: Node[] = model.nodes.map((n) => {
    const p = g.node(n.id);
    return {
      id: n.id,
      type: "person",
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
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: spouse ? "rs" : dir === "TB" ? "bs" : "rs",
      targetHandle: spouse ? "lt" : dir === "TB" ? "tt" : "lt",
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
