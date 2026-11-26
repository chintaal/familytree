import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { QueryError } from "../components/QueryState.tsx";
import { api } from "../lib/api.ts";
import { PageHeading } from "../components/icons.tsx";
import { PersonContextMenu } from "../components/PersonContextMenu.tsx";
import { personUrl, focusInView } from "../lib/links.ts";

export function CousinsPage() {
  const { pid = "" } = useParams();
  const navigate = useNavigate();
  const personQuery = useQuery({ queryKey: ["person", pid], queryFn: () => api.person(pid) });
  const cousinsQuery = useQuery({
    queryKey: ["cousins", pid],
    queryFn: () => api.cousins(pid),
  });

  const { data: person } = personQuery;
  const { data: cousins, isLoading } = cousinsQuery;
  const grouped = new Map<string, typeof cousins>();
  for (const c of cousins ?? []) {
    if (!grouped.has(c.label)) grouped.set(c.label, []);
    grouped.get(c.label)!.push(c);
  }

  if (personQuery.isError || cousinsQuery.isError)
    return (
      <QueryError
        error={personQuery.error || cousinsQuery.error}
        retry={() => {
          personQuery.refetch();
          cousinsQuery.refetch();
        }}
      />
    );
  return (
    <div style={{ maxWidth: 900, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <PageHeading name="cousins">Cousins of {person?.name ?? "…"}</PageHeading>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => navigate(focusInView(pid, "graph"))}>
            View in graph
          </button>
          <button className="btn" onClick={() => navigate(personUrl(pid))}>
            Profile
          </button>
        </div>
      </div>
      {isLoading && <div style={{ color: "var(--color-muted)" }}>Computing cousins…</div>}
      {cousins && cousins.length === 0 && (
        <div className="card" style={{ padding: 20, color: "var(--color-muted)" }}>
          No cousins found in the tree.
        </div>
      )}
      {[...grouped.entries()].map(([label, list]) => (
        <div key={label} className="card" style={{ padding: 16 }}>
          <h3 style={{ marginTop: 0, fontSize: 15, textTransform: "capitalize" }}>
            {label}{" "}
            <span style={{ color: "var(--color-muted)", fontWeight: 400 }}>({list!.length})</span>
          </h3>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))",
              gap: 8,
            }}
          >
            {list!.map((c) => (
              <div
                key={c.pid}
                className="chip"
                style={{ justifyContent: "space-between", padding: "6px 6px 6px 12px", gap: 8 }}
              >
                <Link
                  to={personUrl(c.pid)}
                  style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {c.name}
                </Link>
                <PersonContextMenu pid={c.pid} name={c.name} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
