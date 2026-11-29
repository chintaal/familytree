import { useMemo, useState } from "react";
import * as d3 from "d3";
import type { ClusterSummary } from "@ft/shared";
import { clusterColor } from "../lib/colors.ts";
import { PersonContextMenu } from "../components/PersonContextMenu.tsx";

const TINY_THRESHOLD = 2;

interface PackDatum {
  id: string;
  cluster?: ClusterSummary;
  size: number;
  isTinyBucket?: boolean;
}

interface Props {
  clusters: ClusterSummary[];
  onSelectCluster: (id: number) => void;
  personNames?: Map<string, string>;
}

/** Circle-packed overview of every connected component in the family forest — the
 * entry point when the data is a forest of 1,000+ independent lineages rather than
 * one tree. Large families get their own bubble; the long tail of size-1/2 clusters
 * (unconnected people, isolated couples) collapses into one "unconnected" bucket. */
export function ClusterGalaxy({ clusters, onSelectCluster, personNames }: Props) {
  const [tinyOpen, setTinyOpen] = useState(false);

  const { big, tiny } = useMemo(() => {
    const big = clusters.filter((c) => c.size > TINY_THRESHOLD);
    const tiny = clusters.filter((c) => c.size <= TINY_THRESHOLD);
    return { big, tiny };
  }, [clusters]);

  const tinyTotal = useMemo(() => tiny.reduce((s, c) => s + c.size, 0), [tiny]);

  const size = 900;
  const packed = useMemo(() => {
    const data: PackDatum[] = big.map((c) => ({ id: `c${c.id}`, cluster: c, size: c.size }));
    if (tinyTotal > 0) data.push({ id: "tiny", size: tinyTotal, isTinyBucket: true });
    const root = d3
      .hierarchy<{ children: PackDatum[] }>({ children: data } as unknown as {
        children: PackDatum[];
      })
      .sum((d) => (d as unknown as PackDatum).size ?? 0);
    return d3.pack<{ children: PackDatum[] }>().size([size, size]).padding(6)(root).children ?? [];
  }, [big, tinyTotal, size]);

  const tinyPids = useMemo(() => tiny.flatMap((c) => c.rootPids), [tiny]);

  return (
    <div style={{ width: "100%", height: "100%", overflow: "auto", position: "relative" }}>
      <svg
        data-family-chart="true"
        role="group"
        aria-label="Connected families"
        viewBox={`0 0 ${size} ${size}`}
        width="100%"
        height="100%"
        style={{ display: "block" }}
      >
        {packed.map((node) => {
          const d = node.data as unknown as PackDatum;
          const isTiny = d.isTinyBucket;
          const fill = isTiny ? "var(--color-surface-3)" : clusterColor(d.cluster!.colorIndex);
          const label = isTiny ? "Unconnected people" : d.cluster!.label;
          const labelable = node.r > 28;
          return (
            <g
              key={d.id}
              tabIndex={0}
              role="button"
              aria-label={label + ", " + d.size + " people"}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (isTiny) setTinyOpen(true);
                  else onSelectCluster(d.cluster!.id);
                }
              }}
              transform={`translate(${node.x},${node.y})`}
              style={{ cursor: "pointer" }}
              onClick={() => (isTiny ? setTinyOpen(true) : onSelectCluster(d.cluster!.id))}
            >
              <circle
                r={node.r}
                fill={fill}
                stroke="var(--color-bg)"
                strokeWidth={2}
                fillOpacity={isTiny ? 0.5 : 0.88}
              />
              {labelable && (
                <>
                  <text
                    textAnchor="middle"
                    dy={-2}
                    fontSize={Math.min(15, node.r / 4)}
                    fontWeight={700}
                    fill={isTiny ? "var(--color-muted)" : "#fff"}
                    style={{ pointerEvents: "none" }}
                  >
                    {label.length > 20 ? label.slice(0, 18) + "…" : label}
                  </text>
                  <text
                    textAnchor="middle"
                    dy={14}
                    fontSize={Math.min(12, node.r / 5.5)}
                    fill={isTiny ? "var(--color-faint)" : "rgba(255,255,255,0.85)"}
                    style={{ pointerEvents: "none" }}
                  >
                    {d.size} {d.size === 1 ? "person" : "people"}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>

      {tinyOpen && (
        <div
          className="panel scale-in"
          style={{
            position: "absolute",
            top: 20,
            right: 20,
            width: 300,
            maxHeight: "70%",
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            zIndex: 20,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 14 }}>Unconnected people ({tinyPids.length})</strong>
            <button
              className="icon-btn"
              style={{ width: 22, height: 22 }}
              onClick={() => setTinyOpen(false)}
            >
              ×
            </button>
          </div>
          <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
            {tinyPids.map((pid) => (
              <div
                key={pid}
                className="chip"
                style={{ justifyContent: "space-between", padding: "6px 6px 6px 10px" }}
              >
                <span
                  style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {personNames?.get(pid) ?? pid}
                </span>
                <PersonContextMenu pid={pid} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
