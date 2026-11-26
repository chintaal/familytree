import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { QueryError } from "../components/QueryState.tsx";
import { api } from "../lib/api.ts";
import { Icon, IconLabel, PageHeading } from "../components/icons.tsx";
import { EmptyState } from "../components/EmptyState.tsx";
import { studioUrl } from "../lib/links.ts";
import { BarChart } from "../viz/charts/BarChart.tsx";
import { Donut } from "../viz/charts/Donut.tsx";
import { Pyramid } from "../viz/charts/Pyramid.tsx";
import { SideMatrix } from "../viz/SideMatrix.tsx";

function Stat({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="card" style={{ padding: 18, flex: 1, minWidth: 140 }}>
      <div style={{ fontSize: 30, fontWeight: 800, color: color ?? "var(--color-text)" }}>
        {value}
      </div>
      <div style={{ fontSize: 13, color: "var(--color-muted)", marginTop: 2 }}>{label}</div>
    </div>
  );
}

export function Dashboard() {
  const navigate = useNavigate();
  const statsQuery = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const { data: stats, isLoading } = statsQuery;
  const { data: clusters } = useQuery({ queryKey: ["clusters"], queryFn: api.clusters });
  const { data: marriages } = useQuery({ queryKey: ["marriages"], queryFn: api.marriages });
  const { data: persons } = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const { data: personIndexRows } = useQuery({
    queryKey: ["person-index"],
    queryFn: api.personIndex,
  });
  const { data: quality } = useQuery({ queryKey: ["quality"], queryFn: api.quality });

  const pyramidData = useMemo(() => {
    if (!persons || !personIndexRows) return [];
    const genOf = new Map(personIndexRows.map((r) => [r.pid, r.generation]));
    const buckets = new Map<number, { male: number; female: number }>();
    for (const p of persons) {
      const gen = genOf.get(p.pid) ?? 0;
      if (!buckets.has(gen)) buckets.set(gen, { male: 0, female: 0 });
      const b = buckets.get(gen)!;
      if (p.gender === "M") b.male++;
      else if (p.gender === "F") b.female++;
    }
    return [...buckets.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([generation, b]) => ({ generation, ...b }));
  }, [persons, personIndexRows]);

  const clusterHistogram = useMemo(() => {
    if (!clusters) return [];
    return clusters.slice(0, 10).map((c) => ({ label: c.label, value: c.size }));
  }, [clusters]);

  if (statsQuery.isError)
    return <QueryError error={statsQuery.error} retry={() => statsQuery.refetch()} />;
  if (isLoading || !stats)
    return <div style={{ color: "var(--color-muted)" }}>Loading statistics…</div>;

  if (stats.total === 0)
    return (
      <EmptyState
        icon="importExport"
        title="No family data yet"
        description="Import your Excel workbook to get started."
        action={{ label: "Go to Import", onClick: () => navigate("/import-export") }}
      />
    );

  const taggedPct = stats.total
    ? Math.round(
        ((stats.total - (stats.bySide.find((s) => s.side === "(none)")?.count ?? 0)) /
          stats.total) *
          100,
      )
    : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 1160 }}>
      <PageHeading name="dashboard">Family Overview</PageHeading>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Stat label="Total people" value={stats.total} />
        <Stat label="Living" value={stats.alive} color="var(--color-good)" />
        <Stat label="Deceased" value={stats.deceased} color="var(--color-muted)" />
        <Stat
          label="Generations"
          value={stats.maxGenerationDepth + 1}
          color="var(--color-accent)"
        />
        <Stat label="Families" value={clusters?.length ?? "—"} color="var(--color-primary)" />
      </div>

      <div
        style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 14, alignItems: "stretch" }}
      >
        <div
          className="card"
          style={{
            padding: 18,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <h3 style={{ margin: "0 0 10px", fontSize: 15, alignSelf: "flex-start" }}>Gender</h3>
          <Donut
            data={[
              { label: "Male", value: stats.male, color: "var(--color-male)" },
              { label: "Female", value: stats.female, color: "var(--color-female)" },
              { label: "Unknown", value: stats.unknown, color: "var(--color-unknown)" },
            ]}
            centerValue={stats.total}
            centerLabel="people"
          />
        </div>
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: "0 0 6px", fontSize: 15 }}>Generation × gender pyramid</h3>
          <p style={{ margin: "0 0 4px", fontSize: 11.5, color: "var(--color-faint)" }}>
            By forest-distance generation (birth dates aren't recorded yet)
          </p>
          {pyramidData.length > 0 ? (
            <Pyramid
              data={pyramidData}
              onRowClick={(g) => navigate(studioUrl({ view: "grid", generation: g }))}
            />
          ) : (
            <div style={{ color: "var(--color-muted)", fontSize: 13 }}>Loading…</div>
          )}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: "0 0 14px", fontSize: 15 }}>Largest families</h3>
          <BarChart
            color="var(--color-accent)"
            data={clusterHistogram}
            onBarClick={(d) => {
              const c = clusters?.find((cl) => cl.label === d.label);
              if (c) navigate(studioUrl({ view: "graph", cluster: c.id }));
            }}
          />
        </div>
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: "0 0 14px", fontSize: 15 }}>By family branch</h3>
          <BarChart
            color="var(--color-primary)"
            data={stats.bySide
              .filter((s) => s.side !== "(none)")
              .slice(0, 8)
              .map((s) => ({ label: s.side, value: s.count }))}
            onBarClick={(d) => navigate(studioUrl({ view: "graph", side: d.label }))}
          />
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ margin: "0 0 6px", fontSize: 15 }}>Intermarriage between branches</h3>
        <p style={{ margin: "0 0 12px", fontSize: 11.5, color: "var(--color-faint)" }}>
          Darker cells = more marriages between those two branches
        </p>
        {marriages ? (
          <SideMatrix
            marriages={marriages}
            onCellClick={(side) => navigate(studioUrl({ view: "graph", side }))}
          />
        ) : (
          <div style={{ color: "var(--color-muted)" }}>Loading…</div>
        )}
      </div>

      {quality && taggedPct < 100 && (
        <div
          className="card"
          style={{ padding: 16, display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}
          onClick={() => navigate("/quality")}
        >
          <Icon name="quality" size={20} style={{ color: "var(--color-accent)", flexShrink: 0 }} />
          <div style={{ fontSize: 13.5 }}>
            Only <strong>{taggedPct}%</strong> of people have a branch tag — tagging more unlocks
            richer family coloring and clustering. Review data quality →
          </div>
        </div>
      )}

      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ marginTop: 0, fontSize: 15 }}>Quick actions</h3>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn" onClick={() => navigate("/data")}>
            <IconLabel name="people" size={15}>
              Browse all people
            </IconLabel>
          </button>
          <button className="btn" onClick={() => navigate(studioUrl({ view: "clusters" }))}>
            <IconLabel name="clusters" size={15}>
              Explore the family galaxy
            </IconLabel>
          </button>
          <button className="btn" onClick={() => navigate("/path")}>
            <IconLabel name="relate" size={15}>
              Find how two people relate
            </IconLabel>
          </button>
          <button className="btn" onClick={() => navigate("/quality")}>
            <IconLabel name="quality" size={15}>
              Review data quality
            </IconLabel>
          </button>
        </div>
      </div>
    </div>
  );
}
