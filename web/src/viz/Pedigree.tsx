import { useEffect, useMemo, useRef } from "react";
import * as d3 from "d3";
import type { AncestorNode, Gender } from "@ft/shared";
import { genderColor } from "../lib/format.ts";

const NODE_W = 150;
const NODE_H = 46;

export function Pedigree({ data, onSelect }: { data: AncestorNode; onSelect: (pid: string) => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);

  const layout = useMemo(() => {
    const root = d3.hierarchy<AncestorNode>(data, (d) => [d.father, d.mother].filter(Boolean) as AncestorNode[]);
    d3.tree<AncestorNode>().nodeSize([NODE_H + 16, NODE_W + 70])(root);
    return root;
  }, [data]);

  const nodes = layout.descendants();
  const links = layout.links();

  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;
    const svg = d3.select(svgRef.current);
    const g = d3.select(gRef.current);
    const zoom = d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.2, 2.5]).on("zoom", (e) => g.attr("transform", e.transform.toString()));
    svg.call(zoom);
    const h = svgRef.current.clientHeight || 600;
    svg.call(zoom.transform, d3.zoomIdentity.translate(40, h / 2).scale(0.85));
    return () => { svg.on(".zoom", null); };
  }, [data]);

  return (
    <svg ref={svgRef} style={{ width: "100%", height: "100%", display: "block", cursor: "grab" }}>
      <g ref={gRef}>
        {links.map((l, i) => {
          const sx = l.source.y + NODE_W / 2, sy = l.source.x;
          const tx = l.target.y - NODE_W / 2, ty = l.target.x;
          const mx = (sx + tx) / 2;
          return <path key={i} d={`M${sx},${sy} C${mx},${sy} ${mx},${ty} ${tx},${ty}`} fill="none" stroke="var(--color-border)" strokeWidth={1.5} />;
        })}
        {nodes.map((n) => {
          const color = genderColor(n.data.gender as Gender);
          return (
            <g key={n.data.pid} transform={`translate(${n.y - NODE_W / 2},${n.x - NODE_H / 2})`} style={{ cursor: "pointer" }} onClick={() => onSelect(n.data.pid)}>
              <rect width={NODE_W} height={NODE_H} rx={9} fill="var(--color-surface-2)" stroke={color} strokeWidth={1.5} />
              <rect width={4} height={NODE_H} rx={2} fill={color} />
              <text x={11} y={19} fill="var(--color-text)" fontSize={12.5} fontWeight={600}>{trunc(n.data.name, 18)}</text>
              <text x={11} y={35} fill="var(--color-muted)" fontSize={10.5}>{n.data.generation === 0 ? "self" : `gen +${n.data.generation}`}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function trunc(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
