import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { Pedigree } from "../viz/Pedigree.tsx";
import { IconLabel, PageHeading } from "../components/icons.tsx";

export function PedigreePage() {
  const { pid = "" } = useParams();
  const navigate = useNavigate();
  const [gen, setGen] = useState(6);
  const { data, isLoading } = useQuery({ queryKey: ["ancestors", pid, gen], queryFn: () => api.ancestors(pid, gen) });

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 110px)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12 }}>
        <PageHeading name="pedigree" size={20}>Ancestors of {data?.name ?? "…"}</PageHeading>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: "var(--color-muted)" }}>Generations</span>
          <input type="range" min={2} max={8} value={gen} onChange={(e) => setGen(Number(e.target.value))} />
          <span className="chip">{gen}</span>
          <button className="btn" onClick={() => navigate(`/person/${pid}`)}>Profile</button>
          <button className="btn" onClick={() => navigate(`/tree/${pid}`)}><IconLabel name="tree" size={14}>Descendants</IconLabel></button>
        </div>
      </div>
      <div className="card" style={{ flex: 1, overflow: "hidden", position: "relative" }}>
        {isLoading && <div style={{ padding: 20, color: "var(--color-muted)" }}>Building pedigree…</div>}
        {data && <Pedigree data={data} onSelect={(p) => navigate(`/pedigree/${p}`)} />}
      </div>
    </div>
  );
}
