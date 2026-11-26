import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { genderColor, genderLabel, initials } from "../lib/format.ts";

interface Props {
  pid: string;
  x: number;
  y: number;
}

/** Delayed hover card (mounted ~300ms after entering a node) — quick vitals plus a
 * mini kinship roll-up, without leaving the canvas. Server-side rollups are cheap
 * (memoized index), so this stays snappy even for large families. */
export function PersonHoverCard({ pid, x, y }: Props) {
  const { data: person } = useQuery({ queryKey: ["person", pid], queryFn: () => api.person(pid) });
  const { data: rollups } = useQuery({
    queryKey: ["rollups", pid],
    queryFn: () => api.rollups(pid),
  });

  if (!person) return null;

  const left = Math.min(x + 16, window.innerWidth - 260);
  const top = Math.min(y + 16, window.innerHeight - 200);

  return (
    <div
      className="panel scale-in"
      style={{
        position: "fixed",
        left,
        top,
        width: 230,
        padding: 12,
        zIndex: 100,
        pointerEvents: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <span
          style={{
            width: 30,
            height: 30,
            borderRadius: "50%",
            background: genderColor(person.gender),
            color: "#0b0e13",
            display: "grid",
            placeItems: "center",
            fontSize: 11.5,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {initials(person.name)}
        </span>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontWeight: 700,
              fontSize: 13.5,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {person.name}
          </div>
          <div style={{ fontSize: 11, color: "var(--color-muted)" }}>
            {genderLabel(person.gender)} · Gen {person.generation}
            {person.alive !== null && <> · {person.alive ? "Living" : "Deceased"}</>}
          </div>
        </div>
      </div>
      {rollups && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 9 }}>
          <span className="chip" style={{ fontSize: 10.5, padding: "3px 7px" }}>
            {rollups.children.count} children
          </span>
          <span className="chip" style={{ fontSize: 10.5, padding: "3px 7px" }}>
            {rollups.totalDescendants} descendants
          </span>
          {rollups.totalCousins > 0 && (
            <span className="chip" style={{ fontSize: 10.5, padding: "3px 7px" }}>
              {rollups.totalCousins} cousins
            </span>
          )}
        </div>
      )}
    </div>
  );
}
