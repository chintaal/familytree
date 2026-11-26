import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { Person } from "@ft/shared";
import { QueryError } from "../components/QueryState.tsx";
import { api } from "../lib/api.ts";
import { genderColor, initials } from "../lib/format.ts";
import { useViewPrefsState, ViewPrefsContext } from "../lib/viewPrefs.ts";
import { FamilyCanvas } from "../canvas/FamilyCanvas.tsx";
import { fromRelationshipPath } from "../canvas/model.ts";
import { PersonSearch } from "../components/PersonSearch.tsx";
import { PageHeading } from "../components/icons.tsx";
import { ViewMenu } from "../components/ViewMenu.tsx";
import { pathInView } from "../lib/links.ts";

export function PathFinderPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const viewPrefsState = useViewPrefsState();
  const [selectedPid, setSelectedPid] = useState<string | null>(null);

  const peopleQuery = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const { data: persons } = peopleQuery;
  const personMap = useMemo(() => new Map((persons ?? []).map((p) => [p.pid, p])), [persons]);

  const a = personMap.get(searchParams.get("from") ?? "") ?? null;
  const b = personMap.get(searchParams.get("to") ?? "") ?? null;
  const pick = (key: "from" | "to", person: Person | null) =>
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (person) next.set(key, person.pid);
      else next.delete(key);
      return next;
    });
  const setA = (person: Person | null) => pick("from", person);
  const setB = (person: Person | null) => pick("to", person);

  const relationshipQuery = useQuery({
    queryKey: ["rel", a?.pid, b?.pid],
    queryFn: () => api.relationship(a!.pid, b!.pid),
    enabled: !!a && !!b,
  });

  const { data, isFetching } = relationshipQuery;
  const model = useMemo(() => {
    if (!data?.found || !data.path.length || !a || !b) return { nodes: [], edges: [] };
    return fromRelationshipPath(data.path, a.pid, b.pid, personMap);
  }, [data, a, b, personMap]);

  const showTree = !!data?.found && model.nodes.length > 0;

  if (peopleQuery.isError || relationshipQuery.isError)
    return (
      <QueryError
        error={peopleQuery.error || relationshipQuery.error}
        retry={() => {
          peopleQuery.refetch();
          relationshipQuery.refetch();
        }}
      />
    );
  return (
    <ViewPrefsContext.Provider value={viewPrefsState}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 14,
          minHeight: "calc(100vh - 104px)",
          margin: -24,
          padding: 24,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <PageHeading name="relate">How are they related?</PageHeading>
          {showTree && <ViewMenu />}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, maxWidth: 720 }}>
          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: "var(--color-muted)", marginBottom: 8 }}>
              Person A
            </div>
            {a ? (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      background: genderColor(a.gender),
                      color: "#0b0e13",
                      display: "grid",
                      placeItems: "center",
                      fontSize: 11,
                      fontWeight: 700,
                      flexShrink: 0,
                      boxShadow: "0 0 0 2px var(--color-good)",
                    }}
                  >
                    {initials(a.name)}
                  </span>
                  <strong
                    style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {a.name}
                  </strong>
                </span>
                <button className="btn" onClick={() => setA(null)}>
                  Change
                </button>
              </div>
            ) : (
              <PersonSearch placeholder="Pick first person…" onSelect={setA} />
            )}
          </div>
          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: "var(--color-muted)", marginBottom: 8 }}>
              Person B
            </div>
            {b ? (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      background: genderColor(b.gender),
                      color: "#0b0e13",
                      display: "grid",
                      placeItems: "center",
                      fontSize: 11,
                      fontWeight: 700,
                      flexShrink: 0,
                      boxShadow: "0 0 0 2px var(--color-accent)",
                    }}
                  >
                    {initials(b.name)}
                  </span>
                  <strong
                    style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {b.name}
                  </strong>
                </span>
                <button className="btn" onClick={() => setB(null)}>
                  Change
                </button>
              </div>
            ) : (
              <PersonSearch placeholder="Pick second person…" onSelect={setB} />
            )}
          </div>
        </div>

        {isFetching && <div style={{ color: "var(--color-muted)" }}>Tracing relationship…</div>}

        {data && a && b && !data.found && (
          <div className="card" style={{ padding: 22, color: "var(--color-muted)" }}>
            No known relationship between {a.name} and {b.name}.
          </div>
        )}

        {showTree && a && b && (
          <div
            className="card"
            style={{
              flex: 1,
              minHeight: 480,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              position: "relative",
            }}
          >
            <div
              className="panel"
              style={{
                position: "absolute",
                top: 14,
                left: 14,
                zIndex: 10,
                padding: "10px 16px",
                maxWidth: "min(420px, calc(100% - 28px))",
              }}
            >
              <div style={{ fontSize: 13, color: "var(--color-muted)" }}>
                {b.name} is {a.name}'s
              </div>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 800,
                  color: "var(--color-primary)",
                  marginTop: 2,
                  textTransform: "capitalize",
                }}
              >
                {data!.label}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--color-faint)", marginTop: 6 }}>
                {model.nodes.length} people on the connecting path
              </div>
              <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                <button
                  className="btn btn-sm"
                  onClick={() => navigate(pathInView(a.pid, b.pid, "graph"))}
                >
                  In graph
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => navigate(pathInView(a.pid, b.pid, "tree"))}
                >
                  In tree
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => navigate(pathInView(a.pid, b.pid, "pedigree"))}
                >
                  In pedigree
                </button>
              </div>
            </div>

            <div style={{ position: "absolute", inset: 0 }}>
              <FamilyCanvas
                model={model}
                dir="LR"
                selectedId={selectedPid}
                onSelect={setSelectedPid}
                highlightPath
              />
            </div>

            <div
              style={{
                position: "absolute",
                bottom: 12,
                right: 14,
                zIndex: 10,
                display: "flex",
                gap: 12,
                fontSize: 11.5,
                color: "var(--color-muted)",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    boxShadow: "0 0 0 2px var(--color-good)",
                  }}
                />
                Person A
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    boxShadow: "0 0 0 2px var(--color-accent)",
                  }}
                />
                Person B
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    boxShadow: "0 0 0 1px var(--color-primary)",
                  }}
                />
                On path
              </span>
            </div>
          </div>
        )}
      </div>
    </ViewPrefsContext.Provider>
  );
}
