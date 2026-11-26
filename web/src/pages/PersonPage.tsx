import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { Person } from "@ft/shared";
import { PersonForm } from "../components/PersonForm.tsx";
import { AttachmentsPanel } from "../components/AttachmentsPanel.tsx";
import { CitationsPanel } from "../components/CitationsPanel.tsx";
import { MarriagesPanel } from "../components/MarriagesPanel.tsx";
import { QueryError } from "../components/QueryState.tsx";
import { api, type Relatives } from "../lib/api.ts";
import { genderColor, genderLabel, initials } from "../lib/format.ts";
import { IconLabel } from "../components/icons.tsx";
import { PersonContextMenu } from "../components/PersonContextMenu.tsx";
import { RollupPanel } from "../components/RollupPanel.tsx";
import { FamilyResume } from "../components/FamilyResume.tsx";
import { focusInView, cousinsUrl } from "../lib/links.ts";

function Avatar({
  name,
  gender,
  size = 64,
}: {
  name: string;
  gender: Person["gender"];
  size?: number;
}) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: genderColor(gender),
        color: "#0b0e13",
        display: "grid",
        placeItems: "center",
        fontSize: size / 2.6,
        fontWeight: 800,
        flexShrink: 0,
      }}
    >
      {initials(name)}
    </div>
  );
}

function RelativeLink({ p, role }: { p: Person | null; role: string }) {
  if (!p) return null;
  return (
    <div
      className="card"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 10px",
        borderRadius: 10,
      }}
    >
      <Link
        to={`/person/${p.pid}`}
        style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}
      >
        <Avatar name={p.name} gender={p.gender} size={34} />
        <div>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
          <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{role}</div>
        </div>
      </Link>
      <PersonContextMenu pid={p.pid} name={p.name} />
    </div>
  );
}

export function PersonPage() {
  const { pid = "" } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);

  const personQuery = useQuery({ queryKey: ["person", pid], queryFn: () => api.person(pid) });
  const { data: person } = personQuery;
  const { data: rel } = useQuery({
    queryKey: ["relatives", pid],
    queryFn: () => api.relatives(pid),
  });

  useEffect(() => setEditing(false), [pid]);

  // deep-link support: PersonContextMenu's "Edit" action opens straight into the edit form
  useEffect(() => {
    if (params.get("edit") === "1" && person) {
      setEditing(true);
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("edit");
          return next;
        },
        { replace: true },
      );
    }
  }, [params, person, setParams]);

  if (personQuery.isError)
    return <QueryError error={personQuery.error} retry={() => personQuery.refetch()} />;
  if (!person) return <div style={{ color: "var(--color-muted)" }}>Loading…</div>;
  const relatives = rel as Relatives | undefined;

  const field = (label: string, value: React.ReactNode) => (
    <div>
      <div
        style={{
          fontSize: 11,
          color: "var(--color-muted)",
          textTransform: "uppercase",
          letterSpacing: 0.5,
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: 14, marginTop: 2 }}>{value ?? "—"}</div>
    </div>
  );

  return (
    <div className="person-page">
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div
          className="card"
          style={{ padding: 22, display: "flex", gap: 18, alignItems: "center" }}
        >
          <Avatar name={person.name} gender={person.gender} />
          <div style={{ flex: 1 }}>
            <h1 style={{ margin: 0, fontSize: 24 }}>{person.name}</h1>
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <span className="chip" style={{ color: genderColor(person.gender) }}>
                {genderLabel(person.gender)}
              </span>
              <span className="chip">{person.pid}</span>
              {person.whoseSide && <span className="chip">{person.whoseSide}</span>}
              <span
                className="chip"
                style={{ color: person.alive ? "var(--color-good)" : "var(--color-muted)" }}
              >
                {person.alive === null ? "Status unknown" : person.alive ? "Living" : "Deceased"}
              </span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button className="btn" onClick={() => setEditing((e) => !e)}>
              {editing ? (
                "Cancel"
              ) : (
                <IconLabel name="edit" size={14}>
                  Edit
                </IconLabel>
              )}
            </button>
          </div>
        </div>

        {editing ? (
          <div className="card" style={{ padding: 20 }}>
            <PersonForm
              key={pid}
              mode="edit"
              initial={person}
              onDone={() => setEditing(false)}
              onCancel={() => setEditing(false)}
              onDeleted={() => navigate("/data")}
            />
          </div>
        ) : (
          <div
            className="card"
            style={{ padding: 20, display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16 }}
          >
            {field("Born", person.dob)}
            {field("Place", person.place)}
            {field("Children", person.kidsCount)}
            {field(
              "Father",
              person.fatherName ? (
                <Link to={`/person/${person.fatherPid}`} style={{ color: "var(--color-primary)" }}>
                  {person.fatherName}
                </Link>
              ) : null,
            )}
            {field(
              "Mother",
              person.motherName ? (
                <Link to={`/person/${person.motherPid}`} style={{ color: "var(--color-primary)" }}>
                  {person.motherName}
                </Link>
              ) : null,
            )}
            {field(
              "Spouse",
              person.spouseName ? (
                <Link to={`/person/${person.spousePid}`} style={{ color: "var(--color-primary)" }}>
                  {person.spouseName}
                </Link>
              ) : null,
            )}
            {person.comment && (
              <div style={{ gridColumn: "1 / -1" }}>{field("Comment", person.comment)}</div>
            )}
          </div>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn btn-primary" onClick={() => navigate(focusInView(pid, "tree"))}>
            <IconLabel name="tree" size={15}>
              Descendant tree
            </IconLabel>
          </button>
          <button className="btn" onClick={() => navigate(focusInView(pid, "pedigree"))}>
            <IconLabel name="pedigree" size={15}>
              Ancestors
            </IconLabel>
          </button>
          <button className="btn" onClick={() => navigate(focusInView(pid, "graph"))}>
            <IconLabel name="graph" size={15}>
              Graph
            </IconLabel>
          </button>
          <button className="btn" onClick={() => navigate(cousinsUrl(pid))}>
            <IconLabel name="cousins" size={15}>
              Cousins
            </IconLabel>
          </button>
        </div>

        {relatives && relatives.children.length > 0 && (
          <div className="card" style={{ padding: 18 }}>
            <h3 style={{ marginTop: 0, fontSize: 15 }}>Children ({relatives.children.length})</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))",
                gap: 10,
              }}
            >
              {relatives.children.map((c) => (
                <RelativeLink key={c.pid} p={c} role="Child" />
              ))}
            </div>
          </div>
        )}

        <MarriagesPanel key={`marriages-${pid}`} pid={pid} />
        <AttachmentsPanel key={`attachments-${pid}`} pid={pid} />
        <CitationsPanel key={`citations-${pid}`} person={person} />
        <div className="card" style={{ padding: 18 }}>
          <RollupPanel pid={pid} />
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <FamilyResume pid={pid} />
        <button
          className="btn btn-sm no-print"
          style={{ alignSelf: "flex-start" }}
          onClick={() => window.print()}
        >
          Print résumé
        </button>
        <h3 style={{ margin: "0 0 2px", fontSize: 14, color: "var(--color-muted)" }}>
          Immediate family
        </h3>
        <RelativeLink p={relatives?.father ?? null} role="Father" />
        <RelativeLink p={relatives?.mother ?? null} role="Mother" />
        {relatives?.spouses.map((s) => (
          <RelativeLink key={s.pid} p={s} role="Spouse" />
        ))}
        {relatives && relatives.siblings.length > 0 && (
          <>
            <h3 style={{ margin: "8px 0 2px", fontSize: 14, color: "var(--color-muted)" }}>
              Siblings ({relatives.siblings.length})
            </h3>
            {relatives.siblings.map((s) => (
              <RelativeLink key={s.pid} p={s} role="Sibling" />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
