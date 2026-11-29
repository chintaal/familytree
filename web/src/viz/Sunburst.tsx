import { useMemo, useState } from "react";
import * as d3 from "d3";
import type { TreeNode } from "@ft/shared";
import type { ColorBy } from "../lib/viewPrefs.ts";
import type { PersonIndexMap } from "../canvas/model.ts";
import { resolveTint } from "../lib/colors.ts";

function pathTo(root: TreeNode, pid: string): TreeNode[] {
  const path: TreeNode[] = [];
  const rec = (node: TreeNode): boolean => {
    path.push(node);
    if (node.pid === pid) return true;
    for (const c of node.children) if (rec(c)) return true;
    path.pop();
    return false;
  };
  rec(root);
  return path;
}

const RADIUS = 340;
const DEPTH_CAP = 6;

interface Props {
  root: TreeNode;
  colorBy: ColorBy;
  personIndex: PersonIndexMap;
  onSelect?: (pid: string) => void;
  onFocus?: (pid: string) => void;
}

/** Zoomable descendant sunburst — click a wedge to re-center the sunburst on it
 * (re-rooting the same fetched tree rather than rescaling d3 partition coordinates,
 * which keeps the math simple while giving the same "zoom in" feel). Breadcrumb
 * lets you climb back out. */
export function Sunburst({ root, colorBy, personIndex, onSelect, onFocus }: Props) {
  const [focusPid, setFocusPid] = useState(root.pid);
  const breadcrumb = useMemo(() => pathTo(root, focusPid), [root, focusPid]);
  const focusNode = breadcrumb[breadcrumb.length - 1] ?? root;

  const partitioned = useMemo(() => {
    const h = d3
      .hierarchy(focusNode, (d) => (d.depth - focusNode.depth < DEPTH_CAP ? d.children : undefined))
      .count();
    return d3.partition<TreeNode>().size([2 * Math.PI, RADIUS])(h);
  }, [focusNode]);

  const arcGen = useMemo(
    () =>
      d3
        .arc<d3.HierarchyRectangularNode<TreeNode>>()
        .startAngle((d) => d.x0)
        .endAngle((d) => d.x1)
        .innerRadius((d) => d.y0)
        .outerRadius((d) => d.y1 - 1)
        .padAngle(0.003),
    [],
  );

  const nodes = partitioned.descendants().filter((d) => d.depth > 0);
  const size = RADIUS * 2 + 40;

  return (
    <div style={{ width: "100%", height: "100%", overflow: "auto", position: "relative" }}>
      <div
        className="panel"
        style={{
          position: "absolute",
          top: 14,
          left: 14,
          zIndex: 5,
          padding: "8px 12px",
          display: "flex",
          alignItems: "center",
          gap: 6,
          maxWidth: "60vw",
          overflowX: "auto",
        }}
      >
        {breadcrumb.map((n, i) => (
          <span key={n.pid} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {i > 0 && <span style={{ color: "var(--color-faint)" }}>/</span>}
            <button
              className="btn btn-ghost btn-sm"
              style={{ whiteSpace: "nowrap" }}
              onClick={() => setFocusPid(n.pid)}
            >
              {n.name}
            </button>
          </span>
        ))}
      </div>
      <svg
        data-family-chart="true"
        role="group"
        aria-label="Descendant sunburst"
        viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
        width="100%"
        height="100%"
        style={{ display: "block" }}
      >
        <g>
          <circle
            r={40}
            fill="var(--color-surface-2)"
            stroke="var(--color-border-strong)"
            style={{ cursor: breadcrumb.length > 1 ? "pointer" : "default" }}
            onClick={() =>
              breadcrumb.length > 1 && setFocusPid(breadcrumb[breadcrumb.length - 2].pid)
            }
          />
          <text
            textAnchor="middle"
            dy={4}
            fontSize={11}
            fontWeight={700}
            fill="var(--color-text)"
            style={{ pointerEvents: "none" }}
          >
            {focusNode.name.length > 12 ? focusNode.name.slice(0, 10) + "…" : focusNode.name}
          </text>
          {nodes.map((d) => {
            const idx = personIndex.get(d.data.pid);
            const fill = resolveTint(colorBy, {
              gender: d.data.gender,
              alive: d.data.alive,
              side: null,
              generation: idx?.generation,
              clusterId: idx?.clusterId,
              maxGeneration: 10,
            });
            const midAngle = (d.x0 + d.x1) / 2 - Math.PI / 2;
            const midR = (d.y0 + d.y1) / 2;
            const labelable = (d.x1 - d.x0) * midR > 36;
            const lx = midR * Math.cos(midAngle);
            const ly = midR * Math.sin(midAngle);
            return (
              <g key={d.data.pid}>
                <path
                  tabIndex={0}
                  role="button"
                  aria-label={d.data.name}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect?.(d.data.pid);
                      setFocusPid(d.data.pid);
                    }
                  }}
                  d={arcGen(d) ?? undefined}
                  fill={fill}
                  stroke="var(--color-bg)"
                  strokeWidth={1}
                  style={{ cursor: "pointer" }}
                  onClick={() => {
                    onSelect?.(d.data.pid);
                    setFocusPid(d.data.pid);
                  }}
                  onDoubleClick={() => onFocus?.(d.data.pid)}
                />
                {labelable && (
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    fontSize={10}
                    fill="#fff"
                    style={{ pointerEvents: "none", userSelect: "none" }}
                  >
                    {d.data.name.length > 14 ? d.data.name.slice(0, 12) + "…" : d.data.name}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
