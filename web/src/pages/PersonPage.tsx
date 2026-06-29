import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import type { Person } from "@ft/shared";
import { api, type Relatives } from "../lib/api.ts";
import { genderColor, genderLabel, initials } from "../lib/format.ts";
import { IconLabel } from "../components/icons.tsx";

function Avatar({ name, gender, size = 64 }: { name: string; gender: Person["gender"]; size?: number }) {
  return (
    <div
      style={{
        width: size, height: size, borderRadius: "50%", background: genderColor(gender),
        color: "#0b0e13", display: "grid", placeItems: "center",
        fontSize: size / 2.6, fontWeight: 800, flexShrink: 0,
      }}
    >
      {initials(name)}
    </div>
  );
}

function RelativeLink({ p, role }: { p: Person | null; role: string }) {
  if (!p) return null;
  return (
    <Link
      to={`/person/${p.pid}`}
      style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10 }}
      className="card"
    >
      <Avatar name={p.name} gender={p.gender} size={34} />
      <div>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
        <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{role}</div>
      </div>
    </Link>
  );
}

export function PersonPage() {
  const { pid = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Partial<Person>>({});

  const { data: person } = useQuery({ queryKey: ["person", pid], queryFn: () => api.person(pid) });
  const { data: rel } = useQuery({ queryKey: ["relatives", pid], queryFn: () => api.relatives(pid) });

  const save = useMutation({
    mutationFn: () => api.updatePerson(pid, draft),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["person", pid] });
      qc.invalidateQueries({ queryKey: ["relatives", pid] });
      setEditing(false);
    },
  });

  const remove = useMutation({
    mutationFn: () => api.deletePerson(pid),
    onSuccess: () => navigate("/data"),
  });

  if (!person) return <div style={{ color: "var(--color-muted)" }}>Loading…</div>;
  const relatives = rel as Relatives | undefined;

  const field = (label: string, value: React.ReactNode) => (
    <div>
      <div style={{ fontSize: 11, color: "var(--color-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 14, marginTop: 2 }}>{value || "—"}</div>
    </div>
  );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 18, alignItems: "start" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="card" style={{ padding: 22, display: "flex", gap: 18, alignItems: "center" }}>
          <Avatar name={person.name} gender={person.gender} />
          <div style={{ flex: 1 }}>
            <h1 style={{ margin: 0, fontSize: 24 }}>{person.name}</h1>
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <span className="chip" style={{ color: genderColor(person.gender) }}>{genderLabel(person.gender)}</span>
              <span className="chip">{person.pid}</span>
              {person.whoseSide && <span className="chip">{person.whoseSide}</span>}
              <span className="chip" style={{ color: person.alive ? "var(--color-good)" : "var(--color-muted)" }}>
                {person.alive === null ? "Status unknown" : person.alive ? "Living" : "Deceased"}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button className="btn" onClick={() => { setDraft(person); setEditing((e) => !e); }}>
              {editing ? "Cancel" : <IconLabel name="edit" size={14}>Edit</IconLabel>}
            </button>
          </div>
        </div>

        {editing ? (
          <div className="card" style={{ padding: 20, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <label>Name<input className="input" value={draft.name ?? ""} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <label>Gender
              <select className="input" value={draft.gender ?? "U"} onChange={(e) => setDraft({ ...draft, gender: e.target.value as Person["gender"] })}>
                <option value="M">Male</option><option value="F">Female</option><option value="U">Unknown</option>
              </select>
            </label>
            <label>Date of birth<input className="input" value={draft.dob ?? ""} placeholder="YYYY-MM-DD" onChange={(e) => setDraft({ ...draft, dob: e.target.value || null })} /></label>
            <label>Place<input className="input" value={draft.place ?? ""} onChange={(e) => setDraft({ ...draft, place: e.target.value || null })} /></label>
            <label>Father PID<input className="input" value={draft.fatherPid ?? ""} onChange={(e) => setDraft({ ...draft, fatherPid: e.target.value || null })} /></label>
            <label>Mother PID<input className="input" value={draft.motherPid ?? ""} onChange={(e) => setDraft({ ...draft, motherPid: e.target.value || null })} /></label>
            <label>Spouse PID<input className="input" value={draft.spousePid ?? ""} onChange={(e) => setDraft({ ...draft, spousePid: e.target.value || null })} /></label>
            <label>Branch / Side<input className="input" value={draft.whoseSide ?? ""} onChange={(e) => setDraft({ ...draft, whoseSide: e.target.value || null })} /></label>
            <label>Living
              <select className="input" value={draft.alive === null || draft.alive === undefined ? "" : draft.alive ? "y" : "n"} onChange={(e) => setDraft({ ...draft, alive: e.target.value === "" ? null : e.target.value === "y" })}>
                <option value="">Unknown</option><option value="y">Living</option><option value="n">Deceased</option>
              </select>
            </label>
            <label style={{ gridColumn: "1 / -1" }}>Comment<textarea className="input" rows={2} value={draft.comment ?? ""} onChange={(e) => setDraft({ ...draft, comment: e.target.value || null })} /></label>
            <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10 }}>
              <button className="btn btn-primary" onClick={() => save.mutate()} disabled={save.isPending}>Save changes</button>
              <button className="btn" style={{ color: "var(--color-bad)" }} onClick={() => { if (confirm("Delete this person?")) remove.mutate(); }}>Delete</button>
            </div>
          </div>
        ) : (
          <div className="card" style={{ padding: 20, display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16 }}>
            {field("Born", person.dob)}
            {field("Place", person.place)}
            {field("Children", person.kidsCount)}
            {field("Father", person.fatherName ? <Link to={`/person/${person.fatherPid}`} style={{ color: "var(--color-primary)" }}>{person.fatherName}</Link> : null)}
            {field("Mother", person.motherName ? <Link to={`/person/${person.motherPid}`} style={{ color: "var(--color-primary)" }}>{person.motherName}</Link> : null)}
            {field("Spouse", person.spouseName ? <Link to={`/person/${person.spousePid}`} style={{ color: "var(--color-primary)" }}>{person.spouseName}</Link> : null)}
            {person.comment && <div style={{ gridColumn: "1 / -1" }}>{field("Comment", person.comment)}</div>}
          </div>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-primary" onClick={() => navigate(`/tree/${pid}`)}><IconLabel name="tree" size={15}>Descendant tree</IconLabel></button>
          <button className="btn" onClick={() => navigate(`/pedigree/${pid}`)}><IconLabel name="pedigree" size={15}>Ancestors</IconLabel></button>
          <button className="btn" onClick={() => navigate(`/cousins/${pid}`)}><IconLabel name="cousins" size={15}>Cousins</IconLabel></button>
        </div>

        {relatives && relatives.children.length > 0 && (
          <div className="card" style={{ padding: 18 }}>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Children ({relatives.children.length})</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 10 }}>
              {relatives.children.map((c) => <RelativeLink key={c.pid} p={c} role="Child" />)}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h3 style={{ margin: "0 0 2px", fontSize: 14, color: "var(--color-muted)" }}>Immediate family</h3>
        <RelativeLink p={relatives?.father ?? null} role="Father" />
        <RelativeLink p={relatives?.mother ?? null} role="Mother" />
        {relatives?.spouses.map((s) => <RelativeLink key={s.pid} p={s} role="Spouse" />)}
        {relatives && relatives.siblings.length > 0 && (
          <>
            <h3 style={{ margin: "8px 0 2px", fontSize: 14, color: "var(--color-muted)" }}>Siblings ({relatives.siblings.length})</h3>
            {relatives.siblings.map((s) => <RelativeLink key={s.pid} p={s} role="Sibling" />)}
          </>
        )}
      </div>
    </div>
  );
}
