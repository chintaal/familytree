import { useMemo } from "react";
import type { MarriageRow } from "@ft/shared";

interface Props {
  marriages: MarriageRow[];
  onCellClick?: (side: string) => void;
  topN?: number;
}

/** Intermarriage heatmap — which family branches marry into which. Cell (i,j) counts
 * marriages where one partner is tagged side i and the other side j (order-independent). */
export function SideMatrix({ marriages, onCellClick, topN = 8 }: Props) {
  const { sides, matrix, max } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of marriages) {
      for (const s of [m.sideA, m.sideB]) if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN)
      .map(([s]) => s);
    const idx = new Map(top.map((s, i) => [s, i]));
    const mat: number[][] = top.map(() => top.map(() => 0));
    let max = 0;
    for (const m of marriages) {
      if (!m.sideA || !m.sideB) continue;
      const i = idx.get(m.sideA);
      const j = idx.get(m.sideB);
      if (i === undefined || j === undefined) continue;
      mat[i][j]++;
      if (i !== j) mat[j][i]++;
      max = Math.max(max, mat[i][j], mat[j][i]);
    }
    return { sides: top, matrix: mat, max: Math.max(1, max) };
  }, [marriages, topN]);

  if (!sides.length)
    return (
      <div style={{ color: "var(--color-muted)", fontSize: 13 }}>
        Not enough branch-tagged marriages yet.
      </div>
    );

  const cell = 44;
  const labelW = 110;
  const size = labelW + sides.length * cell;

  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" height={size} style={{ maxWidth: 480 }}>
      {sides.map((s, i) => (
        <text
          key={`row-${s}`}
          x={labelW - 6}
          y={labelW + i * cell + cell / 2}
          dy={4}
          textAnchor="end"
          fontSize={10}
          fill="var(--color-muted)"
        >
          {s.length > 16 ? s.slice(0, 14) + "…" : s}
        </text>
      ))}
      {sides.map((s, j) => (
        <text
          key={`col-${s}`}
          x={labelW + j * cell + cell / 2}
          y={labelW - 8}
          textAnchor="middle"
          fontSize={9.5}
          fill="var(--color-muted)"
          transform={`rotate(-40, ${labelW + j * cell + cell / 2}, ${labelW - 8})`}
        >
          {s.length > 14 ? s.slice(0, 12) + "…" : s}
        </text>
      ))}
      {sides.map((rowSide, i) =>
        sides.map((colSide, j) => {
          const v = matrix[i][j];
          const op = v / max;
          return (
            <g
              key={`${i}-${j}`}
              style={{ cursor: onCellClick ? "pointer" : "default" }}
              onClick={() => onCellClick?.(rowSide)}
            >
              <rect
                x={labelW + j * cell}
                y={labelW + i * cell}
                width={cell - 2}
                height={cell - 2}
                rx={4}
                fill={
                  v
                    ? `color-mix(in srgb, var(--color-primary) ${Math.round(op * 90) + 10}%, var(--color-surface-2))`
                    : "var(--color-surface-2)"
                }
              >
                <title>{`${sides[i]} × ${colSide}: ${v}`}</title>
              </rect>
              {v > 0 && (
                <text
                  x={labelW + j * cell + (cell - 2) / 2}
                  y={labelW + i * cell + (cell - 2) / 2}
                  dy={4}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={700}
                  fill="#fff"
                  style={{ pointerEvents: "none" }}
                >
                  {v}
                </text>
              )}
            </g>
          );
        }),
      )}
    </svg>
  );
}
