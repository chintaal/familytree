import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { RollupGroup, CousinDegreeEntry, DescendantDepthEntry } from "@ft/shared";
import { QueryError } from "./QueryState.tsx";
import { api } from "../lib/api.ts";
import { PersonContextMenu } from "./PersonContextMenu.tsx";

interface Chip {
  label: string;
  count: number;
  pids: string[];
}

function toChip(label: string, g: RollupGroup): Chip {
  return { label, count: g.count, pids: g.pids };
}

function cousinChips(entries: CousinDegreeEntry[]): Chip[] {
  return entries.map((e) => ({
    label: `${["", "1st", "2nd", "3rd"][e.degree] ?? `${e.degree}th`} cousin${e.removed ? ` (×${e.removed} removed)` : "s"}`,
    count: e.count,
    pids: e.pids,
  }));
}

/** Small inline bar chart of "N grandchildren, N great-grandchildren, ..." — no
 * external chart lib needed, just divs sized proportionally to the largest bar. */
function DepthBars({ entries }: { entries: DescendantDepthEntry[] }) {
  const max = Math.max(1, ...entries.map((e) => e.count));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
      {entries.map((e) => (
        <div key={e.depth} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
          <span
            style={{
              width: 92,
              color: "var(--color-muted)",
              textTransform: "capitalize",
              flexShrink: 0,
            }}
          >
            {e.label}
          </span>
          <div
            style={{
              flex: 1,
              height: 7,
              background: "var(--color-surface-2)",
              borderRadius: 4,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${(e.count / max) * 100}%`,
                height: "100%",
                background: "var(--color-primary)",
                borderRadius: 4,
              }}
            />
          </div>
          <span
            style={{
              width: 22,
              textAlign: "right",
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {e.count}
          </span>
        </div>
      ))}
    </div>
  );
}

function Group({
  title,
  chips,
  personNames,
}: {
  title: string;
  chips: Chip[];
  personNames: Map<string, string>;
}) {
  const [openLabel, setOpenLabel] = useState<string | null>(null);
  const total = chips.reduce((s, c) => s + c.count, 0);
  if (total === 0) return null;

  return (
    <div>
      <div
        style={{
          fontSize: 11,
          color: "var(--color-faint)",
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: 0.6,
          marginBottom: 6,
        }}
      >
        {title}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {chips
          .filter((c) => c.count > 0)
          .map((c) => (
            <button
              key={c.label}
              className="chip"
              style={{
                cursor: "pointer",
                border: openLabel === c.label ? "1px solid var(--color-primary)" : undefined,
              }}
              onClick={() => setOpenLabel((l) => (l === c.label ? null : c.label))}
            >
              {c.count} {c.label}
            </button>
          ))}
      </div>
      {openLabel && (
        <div
          className="card"
          style={{
            marginTop: 8,
            padding: 8,
            display: "flex",
            flexDirection: "column",
            gap: 3,
            maxHeight: 220,
            overflowY: "auto",
          }}
        >
          {chips
            .find((c) => c.label === openLabel)
            ?.pids.map((pid) => (
              <div
                key={pid}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "4px 6px",
                  borderRadius: 7,
                }}
              >
                <span
                  style={{
                    fontSize: 13,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {personNames.get(pid) ?? pid}
                </span>
                <PersonContextMenu pid={pid} />
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

/** Full kinship roll-up for one person — descendants by generation, siblings &
 * cousins, elders, in-laws — each count expandable into a clickable people list. */
export function RollupPanel({ pid }: { pid: string }) {
  const rollupsQuery = useQuery({
    queryKey: ["rollups", pid],
    queryFn: () => api.rollups(pid),
  });
  const { data: rollups } = rollupsQuery;
  const { data: persons } = useQuery({
    queryKey: ["persons-all"],
    queryFn: () => api.persons(),
    staleTime: 5 * 60 * 1000,
  });
  const personNames = useMemo(
    () => new Map((persons ?? []).map((p) => [p.pid, p.name])),
    [persons],
  );
  const [collapsed, setCollapsed] = useState(false);

  if (rollupsQuery.isError)
    return <QueryError error={rollupsQuery.error} retry={() => rollupsQuery.refetch()} />;
  if (!rollups) return <div className="skeleton" style={{ height: 100 }} />;

  return (
    <div>
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          width: "100%",
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: 0,
          marginBottom: collapsed ? 0 : 12,
        }}
      >
        <span
          style={{
            fontSize: 11,
            color: "var(--color-muted)",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.6,
            flex: 1,
            textAlign: "left",
          }}
        >
          Family stats
        </span>
        {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </button>

      {!collapsed && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 16 }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{rollups.totalDescendants}</div>
              <div style={{ fontSize: 11, color: "var(--color-muted)" }}>descendants</div>
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{rollups.totalCousins}</div>
              <div style={{ fontSize: 11, color: "var(--color-muted)" }}>cousins</div>
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{rollups.totalAncestors}</div>
              <div style={{ fontSize: 11, color: "var(--color-muted)" }}>ancestors</div>
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{rollups.clusterSize}</div>
              <div style={{ fontSize: 11, color: "var(--color-muted)" }}>family size</div>
            </div>
          </div>

          {rollups.descendantsByDepth.length > 0 && (
            <DepthBars entries={rollups.descendantsByDepth} />
          )}

          <Group
            title="Siblings & cousins"
            chips={[
              toChip("siblings", rollups.siblings),
              toChip("half-siblings", rollups.halfSiblings),
              toChip("nieces/nephews", rollups.niecesNephews),
              ...cousinChips(rollups.cousinsByDegree),
            ]}
            personNames={personNames}
          />

          <Group
            title="Elders"
            chips={[
              toChip("uncles/aunts", rollups.unclesAunts),
              toChip("grand-uncles/aunts", rollups.grandUnclesAunts),
            ]}
            personNames={personNames}
          />

          <Group
            title="Spouses & in-laws"
            chips={[toChip("spouses", rollups.spouses), toChip("in-laws", rollups.inLaws)]}
            personNames={personNames}
          />
        </div>
      )}
    </div>
  );
}
