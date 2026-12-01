import type { Edge } from "@xyflow/react";
import type { ConnectorStyle } from "../lib/viewPrefs.ts";

export type MarriageChildEdgeData = {
  kind: "parent";
  marriage: Pick<Edge, "source" | "target" | "sourceHandle" | "targetHandle">;
  parentEdgeIds: [string, string];
  reverse: boolean;
  connectorStyle: ConnectorStyle;
};

export type MarriageChildLink = Edge<MarriageChildEdgeData, "marriage-child">;

export function isMarriageChildLink(edge: Edge): edge is MarriageChildLink {
  return edge.type === "marriage-child";
}

const pairKey = (a: string, b: string) => JSON.stringify([a, b].sort());

/** Combine rendered links only when both recorded parents share a visible marriage. */
export function connectChildrenToMarriage(
  edges: Edge[],
  reverse: boolean,
  connectorStyle: ConnectorStyle,
): Edge[] {
  const marriages = new Map<string, Edge>();
  const byChild = new Map<string, Edge[]>();
  for (const edge of edges) {
    if (edge.data?.kind === "spouse") {
      marriages.set(pairKey(edge.source, edge.target), edge);
    } else if (edge.data?.kind === "parent") {
      const child = reverse ? edge.source : edge.target;
      const parents = byChild.get(child) ?? [];
      parents.push(edge);
      byChild.set(child, parents);
    }
  }
  const joined = new Map<string, MarriageChildLink>();
  const replaced = new Set<string>();
  for (const parents of byChild.values()) {
    if (parents.length !== 2) continue;
    const [first, second] = parents;
    const [a, b] = reverse ? [first.target, second.target] : [first.source, second.source];
    const marriage = marriages.get(pairKey(a, b));
    if (!marriage || a === b) continue;
    joined.set(first.id, {
      ...first,
      type: "marriage-child",
      ariaLabel: "Shared child connected to marriage line",
      data: {
        kind: "parent",
        marriage,
        parentEdgeIds: [first.id, second.id],
        reverse,
        connectorStyle,
      },
    });
    replaced.add(second.id);
  }
  return edges.filter((edge) => !replaced.has(edge.id)).map((edge) => joined.get(edge.id) ?? edge);
}
