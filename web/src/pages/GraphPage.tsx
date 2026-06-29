import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import cytoscape from "cytoscape";
import { api } from "../lib/api.ts";
import { PageHeading } from "../components/icons.tsx";

export function GraphPage() {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);
  const [side, setSide] = useState<string>("");

  const { data: stats } = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const { data: graph, isFetching } = useQuery({
    queryKey: ["graph", side],
    queryFn: () => api.graph(side || undefined),
    enabled: side !== "",
  });

  // pick a default side once stats load
  useEffect(() => {
    if (!side && stats && stats.bySide.length) setSide(stats.bySide[0].side);
  }, [stats, side]);

  useEffect(() => {
    if (!containerRef.current || !graph) return;
    cyRef.current?.destroy();
    const cy = cytoscape({
      container: containerRef.current,
      elements: [
        ...graph.nodes.map((n) => ({ data: { id: n.id, label: n.label, gender: n.gender } })),
        ...graph.edges.map((e) => ({ data: { id: e.id, source: e.source, target: e.target, kind: e.kind } })),
      ],
      style: [
        { selector: "node", style: {
          "background-color": (n: cytoscape.NodeSingular) => n.data("gender") === "M" ? "#5b9bd5" : n.data("gender") === "F" ? "#e07a9b" : "#8a93a3",
          label: "data(label)", color: "#e7e9ee", "font-size": 8, "text-valign": "center",
          "text-halign": "right", "text-margin-x": 3, width: 14, height: 14, "text-max-width": "80px",
        } },
        { selector: 'edge[kind = "parent"]', style: { width: 1, "line-color": "#3a4150", "curve-style": "bezier", "target-arrow-shape": "triangle", "target-arrow-color": "#3a4150", "arrow-scale": 0.6 } },
        { selector: 'edge[kind = "spouse"]', style: { width: 1.4, "line-color": "#f4b860", "line-style": "dashed", "curve-style": "bezier" } },
      ],
      layout: { name: "breadthfirst", directed: true, spacingFactor: 1.1, padding: 30 } as cytoscape.LayoutOptions,
      wheelSensitivity: 0.3,
    });
    cy.on("tap", "node", (e) => navigate(`/person/${e.target.id()}`));
    cyRef.current = cy;
    return () => cy.destroy();
  }, [graph, navigate]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 110px)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12 }}>
        <PageHeading name="graph" size={20}>Family Graph</PageHeading>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, color: "var(--color-muted)" }}>Branch:</span>
          {stats?.bySide.map((s) => (
            <button key={s.side} className={side === s.side ? "btn btn-primary" : "btn"} onClick={() => setSide(s.side)}>
              {s.side} ({s.count})
            </button>
          ))}
        </div>
      </div>
      <div className="card" style={{ flex: 1, overflow: "hidden", position: "relative" }}>
        {isFetching && <div style={{ position: "absolute", top: 12, left: 14, color: "var(--color-muted)", zIndex: 2 }}>Laying out…</div>}
        <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
        <div style={{ position: "absolute", bottom: 12, left: 14, fontSize: 12, color: "var(--color-muted)" }}>
          Click a node to open the profile · dashed gold = marriage · arrows = parent → child
        </div>
      </div>
    </div>
  );
}
