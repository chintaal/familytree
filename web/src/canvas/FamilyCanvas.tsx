import { useEffect, useMemo } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Node,
  type Edge,
} from "@xyflow/react";
import { PersonNode } from "./PersonNode.tsx";
import { layoutFlow, NODE_W, NODE_H, type Dir, type PersonNodeData } from "./layout.ts";
import { genderHex, type FlowModel } from "./model.ts";

const nodeTypes = { person: PersonNode };

interface Props {
  model: FlowModel;
  dir: Dir;
  selectedId: string | null;
  onSelect: (pid: string | null) => void;
  onFocus?: (pid: string) => void;
}

function Inner({ model, dir, selectedId, onSelect, onFocus }: Props) {
  const rf = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const laid = useMemo(() => layoutFlow(model, dir), [model, dir]);

  // (re)layout whenever the dataset or direction changes, then frame it
  useEffect(() => {
    setNodes(laid.nodes);
    setEdges(laid.edges);
    const id = requestAnimationFrame(() => rf.fitView({ padding: 0.22, duration: 450, minZoom: 0.4, maxZoom: 1.4 }));
    return () => cancelAnimationFrame(id);
  }, [laid, rf, setNodes, setEdges]);

  // reflect external selection (search / palette) and recenter on it
  useEffect(() => {
    setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === selectedId })));
    if (!selectedId) return;
    const n = rf.getNode(selectedId);
    if (n) {
      rf.setCenter(n.position.x + NODE_W / 2, n.position.y + NODE_H / 2, {
        zoom: Math.max(1, rf.getZoom()),
        duration: 500,
      });
    }
  }, [selectedId, rf, setNodes]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      nodeTypes={nodeTypes}
      onNodeClick={(_, n) => onSelect(n.id)}
      onNodeDoubleClick={(_, n) => onFocus?.(n.id)}
      onPaneClick={() => onSelect(null)}
      nodesConnectable={false}
      nodesDraggable
      elevateNodesOnSelect
      minZoom={0.1}
      maxZoom={2.2}
      proOptions={{ hideAttribution: true }}
      defaultEdgeOptions={{ type: "smoothstep" }}
    >
      <Background variant={BackgroundVariant.Dots} gap={24} size={1.6} color="var(--grid-dot)" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap
        pannable
        zoomable
        nodeColor={(n) => genderHex((n.data as PersonNodeData).gender)}
        nodeStrokeWidth={0}
        maskColor="rgba(0,0,0,0.35)"
        style={{ width: 190, height: 130 }}
      />
    </ReactFlow>
  );
}

export function FamilyCanvas(props: Props) {
  if (!props.model.nodes.length) {
    return (
      <div style={{ height: "100%", display: "grid", placeItems: "center", color: "var(--color-muted)" }}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 40, opacity: 0.5 }}>🪢</div>
          <div style={{ marginTop: 8 }}>Nothing to plot here yet.</div>
        </div>
      </div>
    );
  }
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}
