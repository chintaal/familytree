import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  ControlButton,
  MiniMap,
  getNodesBounds,
  getViewportForBounds,
  useNodesState,
  useEdgesState,
  useReactFlow,
  useStore,
  type Node,
  type Edge,
} from "@xyflow/react";
import { deliverChart } from "../lib/chartExport.ts";
import { useQuery } from "@tanstack/react-query";
import { photoApi } from "../lib/api.ts";
import { toPng } from "html-to-image";
import { ImageDown } from "lucide-react";
import { PersonNode } from "./PersonNode.tsx";
import { MarriageEdge } from "./MarriageEdge.tsx";
import { MarriageChildEdge } from "./MarriageChildEdge.tsx";
import { connectChildrenToMarriage, isMarriageChildLink } from "./marriageChildren.ts";
import { layoutFlow, type Dir, type PersonNodeData, type TreeLayoutOptions } from "./layout.ts";
import { layoutBinary } from "./binaryLayout.ts";
import { computeLineage, neighborhoodOf, type FlowModel } from "./model.ts";
import { useViewPrefsOrDefault } from "../lib/viewPrefs.ts";
import { resolveTint } from "../lib/colors.ts";
import { ColorLegend } from "../components/ColorLegend.tsx";
import { PersonHoverCard } from "../components/PersonHoverCard.tsx";
import { EmptyState } from "../components/EmptyState.tsx";

const HOVER_NODE_LIMIT = 800;
const ANIMATE_NODE_LIMIT = 800;

const nodeTypes = { person: PersonNode };
const edgeTypes = { marriage: MarriageEdge, "marriage-child": MarriageChildEdge };

interface Props {
  model: FlowModel;
  dir: Dir;
  selectedId: string | null;
  onSelect: (pid: string | null) => void;
  onFocus?: (pid: string) => void;
  /** Shift-click a second node while one is already selected to relate the two. */
  onRelate?: (a: string, b: string) => void;
  /** Emphasize edges (relationship path view). */
  highlightPath?: boolean;
  layoutMode?: "dagre" | "binary";
  treeLayout?: TreeLayoutOptions;
  /** Required when layoutMode is binary. */
  ancestorMode?: boolean;
  /** Filename stem for PNG export. */
  exportName?: string;
  /** Externally computed dim/highlight set (relationship path overlay). Takes
   * priority over the selection-driven lineage highlight when provided. */
  focusSet?: { nodes: Set<string>; edges: Set<string> } | null;
}

function Inner({
  model,
  dir,
  selectedId,
  onSelect,
  onFocus,
  onRelate,
  highlightPath,
  layoutMode = "dagre",
  treeLayout,
  ancestorMode = false,
  exportName = "family-chart",
  focusSet,
}: Props) {
  const rf = useReactFlow();
  const viewportWidth = useStore((state) => state.width);
  const viewportHeight = useStore((state) => state.height);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { prefs, nodeDims } = useViewPrefsOrDefault();
  const { branchSpacing, reverse } = treeLayout ?? {};
  const { data: portraits } = useQuery({
    queryKey: ["chart-portraits"],
    queryFn: photoApi.chartPortraits,
    enabled: prefs.showPortraits && model.nodes.length > 0,
  });
  const portraitUrls = useMemo(
    () =>
      new Map(
        (prefs.showPortraits ? (portraits ?? []) : []).map(({ pid, portrait }) => [
          pid,
          photoApi.portraitUrl(pid, portrait),
        ]),
      ),
    [prefs.showPortraits, portraits],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const maxGeneration = useMemo(
    () => Math.max(1, ...model.nodes.map((n) => n.generation ?? 0)),
    [model],
  );

  const laid = useMemo(() => {
    if (layoutMode === "binary") {
      return layoutBinary({
        model,
        ancestorMode,
        dir,
        nodeW: nodeDims.w,
        nodeH: nodeDims.h,
        spacing: prefs.spacing,
        branchGap: prefs.branchGap,
        treeArc: prefs.treeArc,
        showCouples: prefs.showCouples,
        showDates: prefs.showDates,
        showSubtitle: prefs.showSubtitle,
        highlightPath,
        colorBy: prefs.colorBy,
        maxGeneration,
      });
    }
    return layoutFlow(
      model,
      dir,
      nodeDims.w,
      nodeDims.h,
      prefs.spacing,
      prefs.showDates,
      prefs.showSubtitle,
      highlightPath,
      prefs.colorBy,
      maxGeneration,
      branchSpacing ? { branchSpacing, reverse } : undefined,
    );
  }, [
    model,
    dir,
    nodeDims,
    layoutMode,
    ancestorMode,
    prefs.spacing,
    prefs.branchGap,
    branchSpacing,
    reverse,
    prefs.treeArc,
    prefs.showCouples,
    prefs.showDates,
    prefs.showSubtitle,
    prefs.colorBy,
    maxGeneration,
    highlightPath,
  ]);

  const lineage = useMemo(() => {
    if (focusSet) return focusSet;
    if (!selectedId || !prefs.highlightLineage || highlightPath) return null;
    if (!model.nodes.some((n) => n.id === selectedId)) return null;
    return computeLineage(model, selectedId);
  }, [model, selectedId, prefs.highlightLineage, highlightPath, focusSet]);

  // Hover-to-highlight: 1-hop neighborhood, debounced, disabled once a persistent
  // highlight (selection lineage / path overlay) is already active or the graph is huge.
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [cardPid, setCardPid] = useState<string | null>(null);
  const [cardPos, setCardPos] = useState({ x: 0, y: 0 });
  const dimTimer = useRef<number | undefined>(undefined);
  const cardTimer = useRef<number | undefined>(undefined);
  const onNodeMouseEnter = useCallback((e: React.MouseEvent, n: Node) => {
    window.clearTimeout(dimTimer.current);
    window.clearTimeout(cardTimer.current);
    const { clientX, clientY } = e;
    dimTimer.current = window.setTimeout(() => setHoverId(n.id), 80);
    cardTimer.current = window.setTimeout(() => {
      setCardPid(n.id);
      setCardPos({ x: clientX, y: clientY });
    }, 300);
  }, []);
  const onNodeMouseLeave = useCallback(() => {
    window.clearTimeout(dimTimer.current);
    window.clearTimeout(cardTimer.current);
    setHoverId(null);
    setCardPid(null);
  }, []);

  const hoverSet = useMemo(() => {
    if (!hoverId || lineage || model.nodes.length > HOVER_NODE_LIMIT) return null;
    return neighborhoodOf(model, hoverId);
  }, [hoverId, lineage, model]);

  const dimSet = lineage ?? hoverSet;
  const displayEdges = useMemo(
    () =>
      branchSpacing && prefs.treeChildConnection === "marriage"
        ? connectChildrenToMarriage(laid.edges, reverse ?? false, prefs.connectorStyle)
        : laid.edges,
    [branchSpacing, reverse, prefs.treeChildConnection, prefs.connectorStyle, laid.edges],
  );

  useEffect(() => {
    setNodes(laid.nodes);
  }, [laid, setNodes]);

  // The inspector changes the measured canvas size. Center only after that size reaches React Flow.
  useEffect(() => {
    if (!viewportWidth || !viewportHeight) return;
    const frame = requestAnimationFrame(() => {
      const selected = selectedId ? rf.getNode(selectedId) : undefined;
      if (!selected) {
        void rf.fitView({ padding: 0.22, minZoom: 0.1, maxZoom: 1.4 });
        return;
      }
      const data = selected.data as PersonNodeData;
      const width = data.nodeW ?? nodeDims.w;
      const height = data.nodeH ?? nodeDims.h;
      void rf.setCenter(selected.position.x + width / 2, selected.position.y + height / 2, {
        zoom: Math.min(Math.max(1, rf.getZoom()), viewportWidth / (width + 24)),
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [laid, nodeDims, rf, selectedId, viewportHeight, viewportWidth]);

  // Selection + dim (lineage or hover) emphasis. Nodes are patched in place (keeps
  // dragged positions); edges are rebuilt from the layout so style overrides reset.
  useEffect(() => {
    setNodes((ns) =>
      ns.map((n) => ({
        ...n,
        selected: n.id === selectedId,
        data: { ...n.data, portraitUrl: portraitUrls.get(n.id) },
        className: dimSet && !dimSet.nodes.has(n.id) ? "ft-dim" : undefined,
      })),
    );
    setEdges(
      displayEdges.map((e) => {
        const joined = isMarriageChildLink(e);
        const type =
          !joined && e.data?.kind === "parent" && prefs.connectorStyle !== "elbow"
            ? prefs.connectorStyle === "curved"
              ? "default"
              : "straight"
            : e.type;
        if (!dimSet) return { ...e, type };
        if (
          dimSet.edges.has(e.id) ||
          (joined && e.data?.parentEdgeIds.some((id) => dimSet.edges.has(id)))
        ) {
          return {
            ...e,
            type,
            zIndex: 3,
            style: { ...e.style, stroke: "var(--color-primary)", strokeWidth: 2.4 },
          };
        }
        return { ...e, type, className: "ft-dim" };
      }),
    );
  }, [
    selectedId,
    dimSet,
    laid.nodes,
    displayEdges,
    setNodes,
    setEdges,
    portraitUrls,
    prefs.connectorStyle,
  ]);

  const [exportError, setExportError] = useState<string | null>(null);
  const exportPng = useCallback(
    (print = false) => {
      setExportError(null);
      const viewport = wrapRef.current?.querySelector<HTMLElement>(".react-flow__viewport");
      if (!viewport) return;
      const chartNodes = rf.getNodes();
      if (!chartNodes.length) {
        setExportError("Choose a chart with at least one person.");
        return;
      }
      const bounds = getNodesBounds(chartNodes);
      const width = Math.min(Math.ceil(bounds.width) + 120, 4096);
      const height = Math.min(Math.ceil(bounds.height) + 120, 4096);
      const vp = getViewportForBounds(bounds, width, height, 0, 2, 0.06);
      const bg =
        getComputedStyle(document.documentElement).getPropertyValue("--color-bg").trim() ||
        "#ffffff";
      toPng(viewport, {
        backgroundColor: bg,
        width,
        height,
        pixelRatio: 2,
        style: {
          width: `${width}px`,
          height: `${height}px`,
          transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})`,
        },
      })
        .then((url) => deliverChart(url, exportName, print))
        .catch((err: Error) => setExportError(`Chart export failed: ${err.message}`));
    },
    [rf, exportName],
  );

  useEffect(() => {
    const element = wrapRef.current;
    const handle = (event: Event) =>
      exportPng((event as CustomEvent<{ print: boolean }>).detail.print);
    element?.addEventListener("ft-export-chart", handle);
    return () => element?.removeEventListener("ft-export-chart", handle);
  }, [exportPng]);

  useEffect(() => {
    const canvas = wrapRef.current;
    if (!canvas) return;
    const handle = async (e: Event) => {
      const { tile, name } = (e as CustomEvent<{ tile: boolean; name: string }>).detail;
      try {
        setExportError(null);
        const { canvasVector, printTiles, saveVector } = await import("../lib/chartVector.ts");
        const svg = await canvasVector(rf.getNodes(), canvas, name);
        if (tile) printTiles(svg, name);
        else saveVector(svg, name);
      } catch (err) {
        setExportError(err instanceof Error ? err.message : "Export failed");
      }
    };
    canvas.addEventListener("ft-vector-chart", handle);
    return () => canvas.removeEventListener("ft-vector-chart", handle);
  }, [rf]);

  const animated = model.nodes.length <= ANIMATE_NODE_LIMIT;

  return (
    <div
      ref={wrapRef}
      className={"ft-chart-canvas " + (animated ? "ft-canvas-animated" : "")}
      data-node-shape={prefs.nodeShape}
      data-node-finish={prefs.nodeFinish}
      style={{ width: "100%", height: "100%" }}
      onKeyDownCapture={(event) => {
        if (!branchSpacing || !["Enter", " "].includes(event.key)) return;
        const target = event.target as HTMLElement;
        if (!target.classList.contains("react-flow__node") || !target.dataset.id) return;
        event.preventDefault();
        event.stopPropagation();
        onSelect(target.dataset.id);
      }}
    >
      {exportError && (
        <div
          role="alert"
          className="notice notice-error no-print"
          style={{ position: "absolute", bottom: 60, left: 12, zIndex: 20 }}
        >
          {exportError}
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={(e, n) => {
          if (e.shiftKey && onRelate && selectedId && selectedId !== n.id)
            onRelate(selectedId, n.id);
          else onSelect(n.id);
        }}
        onNodeDoubleClick={(_, n) => onFocus?.(n.id)}
        onNodeMouseEnter={onNodeMouseEnter}
        onNodeMouseLeave={onNodeMouseLeave}
        onPaneClick={() => onSelect(null)}
        nodesConnectable={false}
        nodesDraggable
        elevateNodesOnSelect
        minZoom={0.1}
        maxZoom={2.2}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ type: "smoothstep" }}
      >
        {prefs.showGrid && (
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1.6}
            color="var(--grid-dot)"
          />
        )}
        <Controls showInteractive={false} position="bottom-left">
          <ControlButton onClick={() => exportPng()} title="Export as PNG">
            <ImageDown
              size={14}
              strokeWidth={2}
              style={{ maxWidth: "unset", maxHeight: "unset" }}
            />
          </ControlButton>
        </Controls>
        {prefs.showMinimap && (
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => {
              const d = n.data as PersonNodeData;
              return resolveTint(prefs.colorBy, {
                gender: d.gender,
                alive: d.alive,
                side: d.side,
                generation: d.generation,
                clusterId: d.clusterId,
                maxGeneration: d.maxGeneration,
              });
            }}
            nodeStrokeWidth={0}
            maskColor="rgba(0,0,0,0.35)"
            style={{ width: 190, height: 130 }}
          />
        )}
      </ReactFlow>
      {prefs.showLegend && (
        <ColorLegend colorBy={prefs.colorBy} model={model} maxGeneration={maxGeneration} />
      )}
      {cardPid && <PersonHoverCard pid={cardPid} x={cardPos.x} y={cardPos.y} />}
    </div>
  );
}

export function FamilyCanvas(props: Props) {
  if (!props.model.nodes.length) {
    return (
      <EmptyState
        icon="empty"
        title="Nothing to plot here yet"
        description="Try a different branch, or pick someone to root this view on."
      />
    );
  }
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}
