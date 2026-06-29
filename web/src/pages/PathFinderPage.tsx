import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { Person } from "@ft/shared";
import { api } from "../lib/api.ts";
import { PersonSearch } from "../components/PersonSearch.tsx";
import { PageHeading } from "../components/icons.tsx";

export function PathFinderPage() {
  const [a, setA] = useState<Person | null>(null);
  const [b, setB] = useState<Person | null>(null);

  const { data, isFetching } = useQuery({
    queryKey: ["rel", a?.pid, b?.pid],
    queryFn: () => api.relationship(a!.pid, b!.pid),
    enabled: !!a && !!b,
  });

  return (
    <div style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 18 }}>
      <PageHeading name="relate">How are they related?</PageHeading>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: "var(--color-muted)", marginBottom: 8 }}>Person A</div>
          {a ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>{a.name}</strong>
              <button className="btn" onClick={() => setA(null)}>Change</button>
            </div>
          ) : (
            <PersonSearch placeholder="Pick first person…" onSelect={setA} />
          )}
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: "var(--color-muted)", marginBottom: 8 }}>Person B</div>
          {b ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>{b.name}</strong>
              <button className="btn" onClick={() => setB(null)}>Change</button>
            </div>
          ) : (
            <PersonSearch placeholder="Pick second person…" onSelect={setB} />
          )}
        </div>
      </div>

      {isFetching && <div style={{ color: "var(--color-muted)" }}>Tracing relationship…</div>}

      {data && a && b && (
        <div className="card" style={{ padding: 22 }}>
          {data.found ? (
            <>
              <div style={{ fontSize: 14, color: "var(--color-muted)" }}>
                {b.name} is {a.name}'s
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: "var(--color-primary)", margin: "4px 0 16px", textTransform: "capitalize" }}>
                {data.label}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                {data.path.map((step, i) => (
                  <span key={step.pid} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {i > 0 && <span style={{ color: "var(--color-muted)", fontSize: 12 }}>→ {step.via} →</span>}
                    <Link to={`/person/${step.pid}`} className="chip" style={{ color: "var(--color-primary)" }}>{step.name}</Link>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div style={{ color: "var(--color-muted)" }}>No known relationship between {a.name} and {b.name}.</div>
          )}
        </div>
      )}
    </div>
  );
}
