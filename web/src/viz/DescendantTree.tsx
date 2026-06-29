import { useEffect, useMemo, useRef } from "react";
import * as d3 from "d3";
import type { TreeNode, Gender } from "@ft/shared";
import { genderColor } from "../lib/format.ts";

const NODE_W = 158;
const NODE_H = 52;

interface Props {
  data: TreeNode;
  onSelect: (pid: string) => void;
}

export function DescendantTree({ data, onSelect }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);

  const layout = useMemo(() => {
    const root = d3.hierarchy<TreeNode>(data, (d) => d.children);
    d3.tree<TreeNode>().nodeSize([NODE_W + 26, NODE_H + 64])(root);
    return root;
  }, [data]);

  const nodes = layout.descendants();
  const links = layout.links();

  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;
    const svg = d3.select(svgRef.current);
    const g = d3.select(gRef.current);
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.15, 2.5])
      .on("zoom", (e) => g.attr("transform", e.transform.toString()));
    svg.call(zoom);
    // initial centering
    const w = svgRef.current.clientWidth || 800;
    const initial = d3.zoomIdentity.translate(w / 2 - 0, 40).scale(0.8);
    svg.call(zoom.transform, initial);
    return () => { svg.on(".zoom", null); };
  }, [data]);

  return (
    <svg ref={svgRef} style={{ width: "100%", height: "100%", display: "block", cursor: "grab" }}>
      <g ref={gRef}>
        {links.map((l, i) => {
          const sx = l.source.x, sy = l.source.y + NODE_H / 2;
          const tx = l.target.x, ty = l.target.y - NODE_H / 2;
          const my = (sy + ty) / 2;
          return (
            <path
              key={i}
              d={`M${sx},${sy} C${sx},${my} ${tx},${my} ${tx},${ty}`}
              fill="none"
              stroke="var(--color-border)"
              strokeWidth={1.5}
            />
          );
        })}
        {nodes.map((n) => (
          <NodeCard key={n.data.pid} node={n.data} x={n.x} y={n.y} onSelect={onSelect} />
        ))}
      </g>
    </svg>
  );
}

function NodeCard({ node, x, y, onSelect }: { node: TreeNode; x: number; y: number; onSelect: (pid: string) => void }) {
  const color = genderColor(node.gender as Gender);
  return (
    <g transform={`translate(${x - NODE_W / 2},${y - NODE_H / 2})`} style={{ cursor: "pointer" }} onClick={() => onSelect(node.pid)}>
      <rect width={NODE_W} height={NODE_H} rx={10} fill="var(--color-surface-2)" stroke={color} strokeWidth={1.5} />
      <rect width={4} height={NODE_H} rx={2} fill={color} />
      <text x={12} y={21} fill="var(--color-text)" fontSize={13} fontWeight={600}>
        {truncate(node.name, 18)}
      </text>
      <text x={12} y={38} fill="var(--color-muted)" fontSize={11}>
        {node.spouse ? `⚭ ${truncate(node.spouse.name, 16)}` : node.pid}
      </text>
    </g>
  );
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
