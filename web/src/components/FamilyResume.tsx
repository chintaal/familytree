import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { genderColor, genderLabel, initials } from "../lib/format.ts";
import { clusterColor } from "../lib/colors.ts";

const ORDINAL = ["zeroth", "first", "second", "third"];
function cousinWord(degree: number): string {
  return ORDINAL[degree] ?? `${degree}th`;
}

/** Shareable "family résumé" — headline counts and a one-line sense of where this
 * person sits in the tree. Also the print target (Phase 8). */
export function FamilyResume({ pid }: { pid: string }) {
  const { data: person } = useQuery({ queryKey: ["person", pid], queryFn: () => api.person(pid) });
  const { data: rollups } = useQuery({
    queryKey: ["rollups", pid],
    queryFn: () => api.rollups(pid),
  });
  const { data: clusters } = useQuery({
    queryKey: ["clusters"],
    queryFn: api.clusters,
    staleTime: 5 * 60 * 1000,
  });

  if (!person || !rollups) return null;
  const cluster = clusters?.find((c) => c.id === rollups.clusterId);
  const firstCousinEntry = rollups.cousinsByDegree.find((c) => c.removed === 0);

  const headlineParts: string[] = [];
  if (rollups.children.count) headlineParts.push(`${rollups.children.count} children`);
  const grandkids = rollups.descendantsByDepth.find((d) => d.depth === 2);
  if (grandkids?.count) headlineParts.push(`${grandkids.count} grandchildren`);
  if (firstCousinEntry?.count)
    headlineParts.push(`${firstCousinEntry.count} ${cousinWord(firstCousinEntry.degree)} cousins`);

  return (
    <div
      id="family-resume"
      className="card"
      style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: genderColor(person.gender),
            color: "#0b0e13",
            display: "grid",
            placeItems: "center",
            fontSize: 16,
            fontWeight: 800,
            flexShrink: 0,
          }}
        >
          {initials(person.name)}
        </span>
        <div>
          <div style={{ fontWeight: 800, fontSize: 16 }}>{person.name}</div>
          <div style={{ fontSize: 12, color: "var(--color-muted)" }}>
            {genderLabel(person.gender)} · Generation {person.generation}
          </div>
        </div>
      </div>

      {headlineParts.length > 0 && (
        <div style={{ fontSize: 14, fontWeight: 600 }}>{headlineParts.join(" · ")}</div>
      )}

      {cluster && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12.5,
            color: "var(--color-muted)",
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: 3,
              background: clusterColor(cluster.colorIndex),
              flexShrink: 0,
            }}
          />
          Generation {person.generation} of the {cluster.label} family, {cluster.size} members
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
        <span className="chip">{rollups.totalDescendants} descendants</span>
        <span className="chip">{rollups.totalAncestors} ancestors</span>
        <span className="chip">{rollups.totalCousins} cousins</span>
        <span className="chip">{rollups.inLaws.count} in-laws</span>
      </div>
    </div>
  );
}
