import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { QueryError } from "../components/QueryState.tsx";
import { api } from "../lib/api.ts";
import { genderColor, genderLabel } from "../lib/format.ts";
import { IconLabel, PageHeading } from "../components/icons.tsx";
import { PersonContextMenu } from "../components/PersonContextMenu.tsx";
import { personUrl } from "../lib/links.ts";

export function DataGridPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("");
  const peopleQuery = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });

  const { data: people } = peopleQuery;

  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const list = people ?? [];
    if (!f) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(f) ||
        p.pid.toLowerCase().includes(f) ||
        (p.place ?? "").toLowerCase().includes(f),
    );
  }, [people, filter]);

  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 14, height: "calc(100vh - 90px)" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <PageHeading name="people">All People</PageHeading>
        <span className="chip">{rows.length}</span>
        <input
          className="input"
          style={{ maxWidth: 280, marginLeft: 12 }}
          placeholder="Filter by name, ID or place…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button
          className="btn btn-primary"
          style={{ marginLeft: "auto" }}
          onClick={() => navigate("/?new=1")}
        >
          <IconLabel name="add" size={15}>
            Add person
          </IconLabel>
        </button>
      </div>

      {peopleQuery.isError && (
        <QueryError error={peopleQuery.error} retry={() => peopleQuery.refetch()} />
      )}
      {peopleQuery.isPending && <p role="status">Loading people…</p>}
      {!peopleQuery.isPending && !peopleQuery.isError && rows.length === 0 && (
        <p className="muted">
          {filter
            ? "No people match this search."
            : "Add a person or import your family to get started."}
        </p>
      )}
      <div className="card" style={{ flex: 1, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead
            style={{ position: "sticky", top: 0, background: "var(--color-surface-2)", zIndex: 1 }}
          >
            <tr style={{ textAlign: "left" }}>
              {["ID", "Name", "Gender", "Born", "Place", "Branch", "Status", ""].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: "10px 14px",
                    color: "var(--color-muted)",
                    fontWeight: 600,
                    fontSize: 12,
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr
                key={p.pid}
                onClick={() => navigate(personUrl(p.pid))}
                style={{ cursor: "pointer", borderTop: "1px solid var(--color-border)" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--color-surface-2)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <td
                  style={{
                    padding: "9px 14px",
                    color: "var(--color-muted)",
                    fontFamily: "monospace",
                    fontSize: 12,
                  }}
                >
                  {p.pid}
                </td>
                <td style={{ padding: "9px 14px", fontWeight: 600 }}>{p.name}</td>
                <td style={{ padding: "9px 14px" }}>
                  <span style={{ color: genderColor(p.gender) }}>{genderLabel(p.gender)}</span>
                </td>
                <td style={{ padding: "9px 14px", color: "var(--color-muted)" }}>{p.dob ?? "—"}</td>
                <td style={{ padding: "9px 14px", color: "var(--color-muted)" }}>
                  {p.place ?? "—"}
                </td>
                <td style={{ padding: "9px 14px" }}>{p.whoseSide ?? "—"}</td>
                <td
                  style={{
                    padding: "9px 14px",
                    color: p.alive ? "var(--color-good)" : "var(--color-muted)",
                  }}
                >
                  {p.alive === null ? "—" : p.alive ? "Living" : "Deceased"}
                </td>
                <td style={{ padding: "9px 14px" }}>
                  <PersonContextMenu pid={p.pid} name={p.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
