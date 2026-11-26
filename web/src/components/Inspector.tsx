import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { Person } from "@ft/shared";
import { QueryError } from "./QueryState.tsx";
import { api, type Relatives } from "../lib/api.ts";
import { genderColor, genderLabel, initials } from "../lib/format.ts";
import { PersonForm } from "./PersonForm.tsx";
import { Icon, IconLabel } from "./icons.tsx";
import { PersonContextMenu } from "./PersonContextMenu.tsx";
import { RollupPanel } from "./RollupPanel.tsx";
import { personUrl, relateUrl } from "../lib/links.ts";

interface Props {
  pid: string | null;
  creating: boolean;
  onClose: () => void;
  onSelectPid: (pid: string) => void;
  onFocusTree: (pid: string) => void;
  onFocusPedigree: (pid: string) => void;
}

function Avatar({
  name,
  gender,
  size = 52,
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

function RelRow({
  p,
  role,
  onClick,
}: {
  p: Person | null;
  role: string;
  onClick: (pid: string) => void;
}) {
  if (!p) return null;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "5px 4px 5px 8px",
        borderRadius: 9,
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--color-surface-2)")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      <button
        onClick={() => onClick(p.pid)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "2px 0",
          background: "transparent",
          border: "none",
          color: "var(--color-text)",
          cursor: "pointer",
          textAlign: "left",
          flex: 1,
          minWidth: 0,
        }}
      >
        <Avatar name={p.name} gender={p.gender} size={30} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontWeight: 600,
              fontSize: 13,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {p.name}
          </div>
          <div style={{ fontSize: 11, color: "var(--color-muted)" }}>{role}</div>
        </span>
      </button>
      <PersonContextMenu pid={p.pid} name={p.name} />
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div
        style={{
          fontSize: 10.5,
          color: "var(--color-muted)",
          textTransform: "uppercase",
          letterSpacing: 0.6,
          fontWeight: 700,
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: 13.5, marginTop: 2 }}>{value || "—"}</div>
    </div>
  );
}

export function Inspector({
  pid,
  creating,
  onClose,
  onSelectPid,
  onFocusTree,
  onFocusPedigree,
}: Props) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setEditing(false);
  }, [pid, creating]);

  const personQuery = useQuery({
    queryKey: ["person", pid],
    queryFn: () => api.person(pid!),
    enabled: !!pid && !creating,
  });
  const { data: person } = personQuery;
  const { data: rel } = useQuery({
    queryKey: ["relatives", pid],
    queryFn: () => api.relatives(pid!),
    enabled: !!pid && !creating,
  });
  const relatives = rel as Relatives | undefined;

  const header = (title: string, subtitle?: string) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "16px 18px",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontWeight: 800,
            fontSize: 16,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {title}
        </div>
        {subtitle && <div style={{ fontSize: 12, color: "var(--color-muted)" }}>{subtitle}</div>}
      </div>
      <button className="icon-btn" onClick={onClose} title="Close (Esc)">
        <Icon name="close" size={16} />
      </button>
    </div>
  );

  const body = (children: React.ReactNode) => (
    <div style={{ flex: 1, overflowY: "auto", padding: 18 }}>{children}</div>
  );

  let content: React.ReactNode;

  if (creating) {
    content = (
      <>
        {header("Add a person", "Create a new family member")}
        {body(
          <PersonForm mode="create" onCancel={onClose} onDone={(newPid) => onSelectPid(newPid)} />,
        )}
      </>
    );
  } else if (!pid) {
    return null;
  } else if (personQuery.isError) {
    content = (
      <>
        {header("Could not load person")}
        {body(<QueryError error={personQuery.error} retry={() => personQuery.refetch()} />)}
      </>
    );
  } else if (!person) {
    content = (
      <>
        {header("Loading…")}
        {body(<div className="skeleton" style={{ height: 120 }} />)}
      </>
    );
  } else if (editing) {
    content = (
      <>
        {header(`Edit ${person.name}`, person.pid)}
        {body(
          <PersonForm
            mode="edit"
            initial={person}
            onCancel={() => setEditing(false)}
            onDone={(savedPid) => {
              setEditing(false);
              onSelectPid(savedPid);
            }}
            onDeleted={onClose}
          />,
        )}
      </>
    );
  } else {
    content = (
      <>
        {header(person.name, person.pid)}
        {body(
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
              <Avatar name={person.name} gender={person.gender} />
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <span className="chip" style={{ color: genderColor(person.gender) }}>
                  {genderLabel(person.gender)}
                </span>
                {person.whoseSide && <span className="chip">{person.whoseSide}</span>}
                <span
                  className="chip"
                  style={{ color: person.alive ? "var(--color-good)" : "var(--color-muted)" }}
                >
                  {person.alive === null ? "Status unknown" : person.alive ? "Living" : "Deceased"}
                </span>
                <span className="chip">Gen {person.generation}</span>
                <span className="chip">Family {person.clusterId}</span>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              <Field label="Born" value={person.dob} />
              <Field label="Place" value={person.place} />
              <Field label="Children" value={person.kidsCount} />
              <Field label="Sibling #" value={person.siblingNumber} />
            </div>
            {person.comment && <Field label="Comment" value={person.comment} />}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn btn-primary btn-sm" onClick={() => setEditing(true)}>
                <IconLabel name="edit" size={14}>
                  Edit
                </IconLabel>
              </button>
              <button className="btn btn-sm" onClick={() => onFocusTree(person.pid)}>
                <IconLabel name="tree" size={14}>
                  Tree from here
                </IconLabel>
              </button>
              <button className="btn btn-sm" onClick={() => onFocusPedigree(person.pid)}>
                <IconLabel name="pedigree" size={14}>
                  Ancestors
                </IconLabel>
              </button>
              <button className="btn btn-sm" onClick={() => navigate(relateUrl(person.pid))}>
                <IconLabel name="cousins" size={14}>
                  Relate to…
                </IconLabel>
              </button>
              <button className="btn btn-sm" onClick={() => navigate(personUrl(person.pid))}>
                <IconLabel name="external" size={14}>
                  Profile
                </IconLabel>
              </button>
            </div>

            <hr className="divider" />

            <div>
              <div
                style={{
                  fontSize: 11,
                  color: "var(--color-muted)",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                  marginBottom: 4,
                }}
              >
                Immediate family
              </div>
              <RelRow p={relatives?.father ?? null} role="Father" onClick={onSelectPid} />
              <RelRow p={relatives?.mother ?? null} role="Mother" onClick={onSelectPid} />
              {relatives?.spouses.map((s) => (
                <RelRow key={s.pid} p={s} role="Spouse" onClick={onSelectPid} />
              ))}
            </div>

            {relatives && relatives.children.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--color-muted)",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                    marginBottom: 4,
                  }}
                >
                  Children ({relatives.children.length})
                </div>
                {relatives.children.map((c) => (
                  <RelRow key={c.pid} p={c} role="Child" onClick={onSelectPid} />
                ))}
              </div>
            )}

            {relatives && relatives.siblings.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--color-muted)",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                    marginBottom: 4,
                  }}
                >
                  Siblings ({relatives.siblings.length})
                </div>
                {relatives.siblings.map((s) => (
                  <RelRow key={s.pid} p={s} role="Sibling" onClick={onSelectPid} />
                ))}
              </div>
            )}

            <hr className="divider" />
            <RollupPanel pid={person.pid} />
          </div>,
        )}
      </>
    );
  }

  return (
    <aside
      className="panel slide-in studio-inspector no-print"
      style={{
        position: "absolute",
        top: 12,
        right: 12,
        bottom: 12,
        width: "min(372px, calc(100% - 24px))",
        display: "flex",
        flexDirection: "column",
        zIndex: 20,
        overflow: "hidden",
      }}
    >
      {content}
    </aside>
  );
}
