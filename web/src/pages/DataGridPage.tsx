import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { genderColor, genderLabel } from "../lib/format.ts";
import { IconLabel, PageHeading } from "../components/icons.tsx";

export function DataGridPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [filter, setFilter] = useState("");
  const { data: people } = useQuery({ queryKey: ["persons"], queryFn: () => api.persons() });

  const create = useMutation({
    mutationFn: () => api.createPerson({ name: "New Person", gender: "U" }),
    onSuccess: (p) => { qc.invalidateQueries({ queryKey: ["persons"] }); navigate(`/person/${p.pid}`); },
  });

  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const list = people ?? [];
    if (!f) return list;
    return list.filter((p) => p.name.toLowerCase().includes(f) || p.pid.toLowerCase().includes(f) || (p.place ?? "").toLowerCase().includes(f));
  }, [people, filter]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, height: "calc(100vh - 90px)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <PageHeading name="people">All People</PageHeading>
        <span className="chip">{rows.length}</span>
        <input className="input" style={{ maxWidth: 280, marginLeft: 12 }} placeholder="Filter by name, ID or place…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button className="btn btn-primary" style={{ marginLeft: "auto" }} onClick={() => create.mutate()}><IconLabel name="add" size={15}>Add person</IconLabel></button>
      </div>

      <div className="card" style={{ flex: 1, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead style={{ position: "sticky", top: 0, background: "var(--color-surface-2)", zIndex: 1 }}>
            <tr style={{ textAlign: "left" }}>
              {["ID", "Name", "Gender", "Born", "Place", "Branch", "Status"].map((h) => (
                <th key={h} style={{ padding: "10px 14px", color: "var(--color-muted)", fontWeight: 600, fontSize: 12 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.pid} onClick={() => navigate(`/person/${p.pid}`)} style={{ cursor: "pointer", borderTop: "1px solid var(--color-border)" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--color-surface-2)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                <td style={{ padding: "9px 14px", color: "var(--color-muted)", fontFamily: "monospace", fontSize: 12 }}>{p.pid}</td>
                <td style={{ padding: "9px 14px", fontWeight: 600 }}>{p.name}</td>
                <td style={{ padding: "9px 14px" }}><span style={{ color: genderColor(p.gender) }}>{genderLabel(p.gender)}</span></td>
                <td style={{ padding: "9px 14px", color: "var(--color-muted)" }}>{p.dob ?? "—"}</td>
                <td style={{ padding: "9px 14px", color: "var(--color-muted)" }}>{p.place ?? "—"}</td>
                <td style={{ padding: "9px 14px" }}>{p.whoseSide ?? "—"}</td>
                <td style={{ padding: "9px 14px", color: p.alive ? "var(--color-good)" : "var(--color-muted)" }}>{p.alive === null ? "—" : p.alive ? "Living" : "Deceased"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
