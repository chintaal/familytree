import * as d3 from "d3";
import type { Node, Edge } from "@xyflow/react";
import type { FlowModel } from "./model.ts";
import type { PersonNodeData } from "./layout.ts";
import type { TreeArc, ColorBy } from "../lib/viewPrefs.ts";

export interface BinaryLayoutOpts {
  model: FlowModel;
  /** Pedigree: edges run child → parent. Descendants: parent → child. */
  ancestorMode: boolean;
  dir: "LR" | "TB";
  nodeW: number;
  nodeH: number;
  spacing: number;
  branchGap: number;
  treeArc: TreeArc;
  showCouples: boolean;
  showDates: boolean;
  showSubtitle: boolean;
  highlightPath?: boolean;
  colorBy?: ColorBy;
  maxGeneration?: number;
}

interface TreeDatum {
  id: string;
  fn: FlowModel["nodes"][0];
  children?: TreeDatum[];
}

function findRootId(model: FlowModel): string | undefined {
  const byGen = model.nodes.find((n) => n.gen === 0);
  if (byGen) return byGen.id;

  // Both orientations (tree: parent→child, pedigree: self→parent) root at the
  // node that is only ever a source of parent edges.
  const parentEdges = model.edges.filter((e) => e.kind === "parent");
  const sources = new Set(parentEdges.map((e) => e.source));
  const targets = new Set(parentEdges.map((e) => e.target));
  return [...sources].find((s) => !targets.has(s));
}

function buildHierarchy(model: FlowModel): d3.HierarchyNode<TreeDatum> | null {
  const nodeMap = new Map(model.nodes.map((n) => [n.id, n]));
  const rootId = findRootId(model);
  if (!rootId || !nodeMap.has(rootId)) return null;

  const childrenOf = new Map<string, string[]>();
  for (const e of model.edges) {
    if (e.kind !== "parent") continue;
    if (!childrenOf.has(e.source)) childrenOf.set(e.source, []);
    childrenOf.get(e.source)!.push(e.target);
  }

  function buildNode(id: string, visiting = new Set<string>()): TreeDatum | null {
    if (visiting.has(id)) return null;
    visiting.add(id);
    const fn = nodeMap.get(id);
    if (!fn) return null;
    const childIds = childrenOf.get(id) ?? [];
    const children = childIds
      .map((cid) => buildNode(cid, visiting))
      .filter((c): c is TreeDatum => c !== null);
    return children.length ? { id, fn, children } : { id, fn };
  }

  const rootData = buildNode(rootId);
  if (!rootData) return null;
  return d3.hierarchy(rootData, (d) => d.children);
}

function lcaSpread(
  a: d3.HierarchyPointNode<TreeDatum>,
  b: d3.HierarchyPointNode<TreeDatum>,
): number {
  const ancestorsA = new Set<d3.HierarchyPointNode<TreeDatum>>();
  let n: d3.HierarchyPointNode<TreeDatum> | null = a;
  while (n) {
    ancestorsA.add(n);
    n = n.parent;
  }
  n = b;
  while (n && !ancestorsA.has(n)) n = n.parent;
  const lcaDepth = n?.depth ?? 0;
  return a.depth - lcaDepth + (b.depth - lcaDepth);
}

function placeSpouses(
  model: FlowModel,
  positions: Map<string, { x: number; y: number }>,
  nodeW: number,
  nodeH: number,
  dir: "LR" | "TB",
): void {
  const offsetBySource = new Map<string, number>();
  for (const e of model.edges) {
    if (e.kind !== "spouse") continue;
    const a = positions.get(e.source);
    if (!a || positions.has(e.target)) continue;
    const offset = (offsetBySource.get(e.source) ?? 0) + 1;
    offsetBySource.set(e.source, offset);
    const size = dir === "LR" ? nodeH : nodeW;
    const step = size + Math.round(size * 0.14);
    if (dir === "LR") {
      positions.set(e.target, { x: a.x, y: a.y + step * offset });
    } else {
      positions.set(e.target, { x: a.x + step * offset, y: a.y });
    }
  }
}

function normalizePositions(positions: Map<string, { x: number; y: number }>, pad = 40): void {
  let minX = Infinity;
  let minY = Infinity;
  for (const p of positions.values()) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
  }
  const ox = pad - minX;
  const oy = pad - minY;
  for (const [id, p] of positions) {
    positions.set(id, { x: p.x + ox, y: p.y + oy });
  }
}

/** Binary-tree layout with branch gaps, arc spread, and couple connectors. */
export function layoutBinary(opts: BinaryLayoutOpts): { nodes: Node[]; edges: Edge[] } {
  const {
    model,
    ancestorMode,
    dir,
    nodeW,
    nodeH,
    spacing,
    branchGap,
    treeArc,
    showCouples,
    showDates,
    showSubtitle,
    highlightPath,
    colorBy = "gender",
    maxGeneration = 8,
  } = opts;

  const root = buildHierarchy(model);
  if (!root) return { nodes: [], edges: [] };

  const vGap = Math.round((nodeH + 16) * spacing);
  const hGap = Math.round((nodeW + 70) * spacing);
  const arcFactor = Number(treeArc) / 180;
  const isRadial = treeArc === "360";

  const separation = (a: d3.HierarchyPointNode<TreeDatum>, b: d3.HierarchyPointNode<TreeDatum>) => {
    if (a.parent === b.parent) {
      return showCouples && a.parent?.children?.length === 2 ? 1.12 : 1;
    }
    const spread = lcaSpread(a, b);
    return 2 + spread * branchGap * 0.65;
  };

  const treeLayout = d3.tree<TreeDatum>().separation(separation);

  if (isRadial) {
    const maxDepth = Math.max(root.height, 1);
    treeLayout.size([2 * Math.PI, maxDepth * hGap]);
  } else if (ancestorMode) {
    treeLayout.nodeSize([vGap, hGap]);
  } else {
    treeLayout.nodeSize([Math.round((nodeW + 26) * spacing), Math.round((nodeH + 64) * spacing)]);
  }

  const laidRoot = treeLayout(root);

  const positions = new Map<string, { x: number; y: number }>();

  if (isRadial) {
    laidRoot.each((node) => {
      const angle = node.x - Math.PI / 2;
      const r = node.y;
      positions.set(node.data.id, {
        x: r * Math.cos(angle),
        y: r * Math.sin(angle),
      });
    });
  } else if (ancestorMode && dir === "LR") {
    laidRoot.each((node) => {
      positions.set(node.data.id, {
        x: node.y,
        y: node.x * arcFactor,
      });
    });
  } else {
    laidRoot.each((node) => {
      positions.set(node.data.id, { x: node.x * arcFactor, y: node.y });
    });
  }

  if (showCouples && !ancestorMode) placeSpouses(model, positions, nodeW, nodeH, dir);
  normalizePositions(positions);

  const nodes: Node[] = model.nodes
    .filter((n) => positions.has(n.id))
    .map((n) => {
      const p = positions.get(n.id)!;
      return {
        id: n.id,
        type: "person",
        position: { x: p.x - nodeW / 2, y: p.y - nodeH / 2 },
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

  const parentEdges: Edge[] = model.edges
    .filter((e) => e.kind === "parent" && positions.has(e.source) && positions.has(e.target))
    .map((e) => {
      const onPath = highlightPath;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: ancestorMode ? "rs" : dir === "TB" ? "bs" : "rs",
        targetHandle: ancestorMode ? "lt" : dir === "TB" ? "tt" : "lt",
        type: "smoothstep",
        zIndex: 1,
        style: {
          stroke: onPath ? "var(--color-primary)" : "var(--color-border-strong)",
          strokeWidth: onPath ? 2.4 : 1.6,
        },
        animated: onPath,
        data: { kind: e.kind },
      };
    });

  const marriageEdges: Edge[] = [];
  if (showCouples) {
    if (ancestorMode) {
      root.each((node) => {
        if (node.children?.length !== 2) return;
        const [a, b] = node.children;
        if (!positions.has(a.data.id) || !positions.has(b.data.id)) return;
        marriageEdges.push({
          id: `marriage:${a.data.id}-${b.data.id}`,
          source: a.data.id,
          target: b.data.id,
          type: "marriage",
          sourceHandle: "lt",
          targetHandle: "lt",
          zIndex: 2,
          data: { kind: "marriage" },
        });
      });
    }

    for (const e of model.edges) {
      if (e.kind !== "spouse") continue;
      if (!positions.has(e.source) || !positions.has(e.target)) continue;
      marriageEdges.push({
        id: e.id,
        source: e.source,
        target: e.target,
        type: "marriage",
        sourceHandle: "rs",
        targetHandle: "lt",
        zIndex: 2,
        data: { kind: "marriage" },
      });
    }
  }

  return { nodes, edges: [...parentEdges, ...marriageEdges] };
}
