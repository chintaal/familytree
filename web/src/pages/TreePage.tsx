import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { DescendantTree } from "../viz/DescendantTree.tsx";
import { IconLabel, PageHeading } from "../components/icons.tsx";

export function TreePage() {
  const { pid = "" } = useParams();
  const navigate = useNavigate();
  const [depth, setDepth] = useState(5);
  const { data, isLoading } = useQuery({ queryKey: ["tree", pid, depth], queryFn: () => api.tree(pid, depth) });

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 110px)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12 }}>
        <PageHeading name="tree" size={20}>Descendants of {data?.name ?? "…"}</PageHeading>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: "var(--color-muted)" }}>Depth</span>
          <input type="range" min={1} max={8} value={depth} onChange={(e) => setDepth(Number(e.target.value))} />
          <span className="chip">{depth}</span>
          <button className="btn" onClick={() => navigate(`/person/${pid}`)}>Profile</button>
          <button className="btn" onClick={() => navigate(`/pedigree/${pid}`)}><IconLabel name="pedigree" size={14}>Ancestors</IconLabel></button>
        </div>
      </div>
      <div className="card" style={{ flex: 1, overflow: "hidden", position: "relative" }}>
        {isLoading && <div style={{ padding: 20, color: "var(--color-muted)" }}>Building tree…</div>}
        {data && <DescendantTree data={data} onSelect={(p) => navigate(`/tree/${p}`)} />}
        <div style={{ position: "absolute", bottom: 12, left: 14, fontSize: 12, color: "var(--color-muted)" }}>
          Scroll to zoom · drag to pan · click a card to re-root
        </div>
      </div>
    </div>
  );
}
