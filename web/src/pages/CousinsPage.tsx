import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { PageHeading } from "../components/icons.tsx";

export function CousinsPage() {
  const { pid = "" } = useParams();
  const navigate = useNavigate();
  const { data: person } = useQuery({ queryKey: ["person", pid], queryFn: () => api.person(pid) });
  const { data: cousins, isLoading } = useQuery({ queryKey: ["cousins", pid], queryFn: () => api.cousins(pid) });

  const grouped = new Map<string, typeof cousins>();
  for (const c of cousins ?? []) {
    if (!grouped.has(c.label)) grouped.set(c.label, []);
    grouped.get(c.label)!.push(c);
  }

  return (
    <div style={{ maxWidth: 900, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <PageHeading name="cousins">Cousins of {person?.name ?? "…"}</PageHeading>
        <button className="btn" style={{ marginLeft: "auto" }} onClick={() => navigate(`/person/${pid}`)}>Profile</button>
      </div>
      {isLoading && <div style={{ color: "var(--color-muted)" }}>Computing cousins…</div>}
      {cousins && cousins.length === 0 && <div className="card" style={{ padding: 20, color: "var(--color-muted)" }}>No cousins found in the tree.</div>}
      {[...grouped.entries()].map(([label, list]) => (
        <div key={label} className="card" style={{ padding: 16 }}>
          <h3 style={{ marginTop: 0, fontSize: 15, textTransform: "capitalize" }}>{label} <span style={{ color: "var(--color-muted)", fontWeight: 400 }}>({list!.length})</span></h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: 8 }}>
            {list!.map((c) => (
              <Link key={c.pid} to={`/person/${c.pid}`} className="chip" style={{ justifyContent: "flex-start", padding: "8px 12px" }}>
                {c.name}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
