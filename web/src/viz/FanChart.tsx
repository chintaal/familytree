import { useMemo, useState } from "react";
import { arc as d3arc } from "d3";
import type { AncestorNode } from "@ft/shared";
import type { ColorBy } from "../lib/viewPrefs.ts";
import type { PersonIndexMap } from "../canvas/model.ts";
import { resolveTint } from "../lib/colors.ts";

interface Seg {
  pid: string;
  name: string;
  gender: AncestorNode["gender"];
  alive: boolean | null;
  generation: number;
  startAngle: number;
  endAngle: number;
  innerR: number;
  outerR: number;
}

const RING_WIDTH = 70;
const MAX_GEN_DEFAULT = 7;

function buildSegments(root: AncestorNode, maxGen: number): Seg[] {
  const segs: Seg[] = [];
  const rec = (node: AncestorNode | null, gen: number, idx: number) => {
    if (!node || gen > maxGen) return;
    const count = 2 ** gen;
    const angleEach = (2 * Math.PI) / count;
    const startAngle = idx * angleEach;
    segs.push({
      pid: node.pid,
      name: node.name,
      gender: node.gender,
      alive: node.alive,
      generation: gen,
      startAngle,
      endAngle: startAngle + angleEach,
      innerR: gen === 0 ? 0 : gen * RING_WIDTH,
      outerR: (gen + 1) * RING_WIDTH,
    });
    rec(node.father, gen + 1, idx * 2);
    rec(node.mother, gen + 1, idx * 2 + 1);
  };
  rec(root, 0, 0);
  return segs;
}

interface Props {
  root: AncestorNode;
  colorBy: ColorBy;
  personIndex: PersonIndexMap;
  onFocus?: (pid: string) => void;
  onSelect?: (pid: string) => void;
}

/** Classic radial ancestor fan: self at center, each generation ring split into
 * 2x the wedges of the one before (ahnentafel ordering — father first half, mother
 * second half, recursively). Capped at 7 generations by default for readability. */
export function FanChart({ root, colorBy, personIndex, onFocus, onSelect }: Props) {
  const [maxGen, setMaxGen] = useState(MAX_GEN_DEFAULT);
  const segs = useMemo(() => buildSegments(root, maxGen), [root, maxGen]);
  const outerRadius = Math.max(RING_WIDTH, ...segs.map((s) => s.outerR));
  const size = outerRadius * 2 + 60;

  const arcGen = useMemo(
    () =>
      d3arc<Seg>()
        .innerRadius((d) => d.innerR)
        .outerRadius((d) => d.outerR)
        .startAngle((d) => d.startAngle)
        .endAngle((d) => d.endAngle)
        .padAngle(0.004)
        .cornerRadius(1),
    [],
  );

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
          gap: 8,
        }}
      >
        <span style={{ fontSize: 12, color: "var(--color-muted)" }}>Generations</span>
        <input
          type="range"
          aria-label="Fan generations"
          className="view-range"
          min={2}
          max={8}
          step={1}
          value={maxGen}
          onChange={(e) => setMaxGen(Number(e.target.value))}
          style={{ width: 100 }}
        />
        <span style={{ fontSize: 12, fontWeight: 700 }}>{maxGen}</span>
      </div>
      <svg
        data-family-chart="true"
        role="group"
        aria-label="Ancestor fan"
        viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
        width="100%"
        height="100%"
        style={{ display: "block" }}
      >
        <g>
          {segs.map((s) => {
            const idx = personIndex.get(s.pid);
            const fill = resolveTint(colorBy, {
              gender: s.gender,
              alive: s.alive,
              side: null,
              generation: idx?.generation,
              clusterId: idx?.clusterId,
              maxGeneration: 10,
            });
            const midAngle = (s.startAngle + s.endAngle) / 2 - Math.PI / 2;
            const midR = (s.innerR + s.outerR) / 2;
            const labelable = (s.endAngle - s.startAngle) * midR > 40;
            const lx = midR * Math.cos(midAngle);
            const ly = midR * Math.sin(midAngle);
            const rotateDeg =
              (midAngle * 180) / Math.PI +
              (midAngle > Math.PI / 2 && midAngle < (3 * Math.PI) / 2 ? 180 : 0);
            return (
              <g key={`${s.pid}-${s.generation}-${s.startAngle}`}>
                <path
                  tabIndex={0}
                  role="button"
                  aria-label={s.name + ", generation " + s.generation}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect?.(s.pid);
                    }
                  }}
                  d={arcGen(s) ?? undefined}
                  fill={fill}
                  stroke="var(--color-bg)"
                  strokeWidth={1}
                  style={{ cursor: "pointer" }}
                  onClick={() => onSelect?.(s.pid)}
                  onDoubleClick={() => onFocus?.(s.pid)}
                />
                {labelable && (
                  <text
                    x={lx}
                    y={ly}
                    transform={`rotate(${rotateDeg}, ${lx}, ${ly})`}
                    textAnchor="middle"
                    fontSize={s.generation === 0 ? 13 : 10.5}
                    fontWeight={s.generation === 0 ? 700 : 500}
                    fill="#fff"
                    style={{ pointerEvents: "none", userSelect: "none" }}
                  >
                    {s.name.length > 18 ? s.name.slice(0, 16) + "…" : s.name}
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
