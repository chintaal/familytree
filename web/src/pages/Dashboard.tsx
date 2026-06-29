import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api.ts";
import { Icon, IconLabel } from "../components/icons.tsx";

function Stat({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="card" style={{ padding: 18, flex: 1, minWidth: 140 }}>
      <div style={{ fontSize: 30, fontWeight: 800, color: color ?? "var(--color-text)" }}>{value}</div>
      <div style={{ fontSize: 13, color: "var(--color-muted)", marginTop: 2 }}>{label}</div>
    </div>
  );
}

function Bars({ title, data, color }: { title: string; data: { label: string; value: number }[]; color: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="card" style={{ padding: 18 }}>
      <h3 style={{ margin: "0 0 14px", fontSize: 15 }}>{title}</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {data.map((d) => (
          <div key={d.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 90, fontSize: 12, color: "var(--color-muted)", textAlign: "right" }}>{d.label}</div>
            <div style={{ flex: 1, background: "var(--color-bg)", borderRadius: 6, height: 18, overflow: "hidden" }}>
              <div style={{ width: `${(d.value / max) * 100}%`, background: color, height: "100%" }} />
            </div>
            <div style={{ width: 48, fontSize: 12, fontWeight: 600 }}>{d.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Dashboard() {
  const navigate = useNavigate();
  const { data: stats, isLoading } = useQuery({ queryKey: ["stats"], queryFn: api.stats });

  if (isLoading || !stats) return <div style={{ color: "var(--color-muted)" }}>Loading statistics…</div>;

  if (stats.total === 0)
    return (
      <div className="card" style={{ padding: 40, textAlign: "center" }}>
        <div style={{ color: "var(--color-primary)", marginBottom: 8 }}><Icon name="empty" size={44} strokeWidth={1.5} /></div>
        <h2>No family data yet</h2>
        <p style={{ color: "var(--color-muted)" }}>Import your Excel workbook to get started.</p>
        <button className="btn btn-primary" onClick={() => navigate("/import-export")}>
          Go to Import
        </button>
      </div>
    );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 1100 }}>
      <h1 style={{ margin: 0, fontSize: 24 }}>Family Overview</h1>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Stat label="Total people" value={stats.total} />
        <Stat label="Male" value={stats.male} color="var(--color-male)" />
        <Stat label="Female" value={stats.female} color="var(--color-female)" />
        <Stat label="Living" value={stats.alive} color="var(--color-good)" />
        <Stat label="Deceased" value={stats.deceased} color="var(--color-muted)" />
        <Stat label="Generations" value={stats.maxGenerationDepth + 1} color="var(--color-accent)" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Bars
          title="People per generation"
          color="var(--color-primary)"
          data={stats.byGeneration.map((g) => ({ label: `Gen ${g.generation + 1}`, value: g.count }))}
        />
        <Bars
          title="By family branch"
          color="var(--color-accent)"
          data={stats.bySide.slice(0, 8).map((s) => ({ label: s.side, value: s.count }))}
        />
      </div>

      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ marginTop: 0, fontSize: 15 }}>Quick actions</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn" onClick={() => navigate("/data")}><IconLabel name="people" size={15}>Browse all people</IconLabel></button>
          <button className="btn" onClick={() => navigate("/graph")}><IconLabel name="graph" size={15}>Explore the graph</IconLabel></button>
          <button className="btn" onClick={() => navigate("/path")}><IconLabel name="relate" size={15}>Find how two people relate</IconLabel></button>
          <button className="btn" onClick={() => navigate("/quality")}><IconLabel name="quality" size={15}>Review data quality</IconLabel></button>
        </div>
      </div>
    </div>
  );
}
