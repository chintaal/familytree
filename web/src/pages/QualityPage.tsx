import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { QueryError } from "../components/QueryState.tsx";
import { api } from "../lib/api.ts";
import { PageHeading } from "../components/icons.tsx";

function Section({
  title,
  count,
  tone,
  children,
}: {
  title: string;
  count: number;
  tone?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <h3 style={{ marginTop: 0, fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>
        {title}
        <span className="chip" style={{ color: tone ?? "var(--color-accent)" }}>
          {count}
        </span>
      </h3>
      {count === 0 ? (
        <div style={{ color: "var(--color-good)", fontSize: 13 }}>✓ All good</div>
      ) : (
        children
      )}
    </div>
  );
}

function PidList({ pids }: { pids: string[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 160, overflow: "auto" }}>
      {pids.slice(0, 120).map((pid) => (
        <Link
          key={pid}
          to={`/person/${pid}`}
          className="chip"
          style={{ fontFamily: "monospace", fontSize: 11 }}
        >
          {pid}
        </Link>
      ))}
      {pids.length > 120 && <span className="chip">+{pids.length - 120} more</span>}
    </div>
  );
}

export function QualityPage() {
  const query = useQuery({ queryKey: ["quality"], queryFn: api.quality });
  const { data, isLoading } = query;
  if (query.isError) return <QueryError error={query.error} retry={() => query.refetch()} />;
  if (isLoading || !data)
    return <div style={{ color: "var(--color-muted)" }}>Analyzing data quality…</div>;

  return (
    <div style={{ maxWidth: 1000, display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="section-heading">
        <PageHeading name="quality">Data Quality</PageHeading>
        <Link to="/merge" className="btn">
          Merge duplicates
        </Link>
      </div>
      <p style={{ color: "var(--color-muted)", marginTop: -4 }}>
        Gaps and inconsistencies found in your family data — click any ID to fix it.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Section title="Missing date of birth" count={data.missingDob.length}>
          <PidList pids={data.missingDob} />
        </Section>
        <Section title="Missing gender" count={data.missingGender.length}>
          <PidList pids={data.missingGender} />
        </Section>
        <Section title="Missing place" count={data.missingPlace.length}>
          <PidList pids={data.missingPlace} />
        </Section>
        <Section title="Isolated (no relatives)" count={data.isolatedPeople.length}>
          <PidList pids={data.isolatedPeople} />
        </Section>
        <Section
          title="Broken parent references"
          count={data.orphanParentRefs.length}
          tone="var(--color-bad)"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
            {data.orphanParentRefs.slice(0, 40).map((o, i) => (
              <div key={i}>
                <Link to={`/person/${o.pid}`} style={{ color: "var(--color-primary)" }}>
                  {o.pid}
                </Link>{" "}
                → missing {o.missing}
              </div>
            ))}
          </div>
        </Section>
        <Section title="Ancestry cycles" count={data.cycles.length} tone="var(--color-bad)">
          <div style={{ fontSize: 12 }}>
            {data.cycles.slice(0, 10).map((c, i) => (
              <div key={i}>{c.join(" → ")}</div>
            ))}
          </div>
        </Section>
      </div>

      <Section title="Possible duplicate names" count={data.duplicateNames.length}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            maxHeight: 260,
            overflow: "auto",
          }}
        >
          {data.duplicateNames.slice(0, 60).map((d) => (
            <div key={d.name} style={{ fontSize: 13 }}>
              <strong>{d.name}</strong>{" "}
              {d.pids.length > 1 && (
                <Link
                  className="btn btn-sm"
                  style={{ marginLeft: 8 }}
                  to={`/merge?target=${d.pids[0]}&source=${d.pids[1]}`}
                >
                  Review merge
                </Link>
              )}
              {d.pids.map((pid) => (
                <Link
                  key={pid}
                  to={`/person/${pid}`}
                  className="chip"
                  style={{ marginLeft: 4, fontFamily: "monospace", fontSize: 11 }}
                >
                  {pid}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
