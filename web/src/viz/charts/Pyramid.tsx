import * as d3 from "d3";

export interface PyramidRow {
  generation: number;
  male: number;
  female: number;
}

interface Props {
  data: PyramidRow[];
  onRowClick?: (generation: number) => void;
}

/** Generation × gender population pyramid — works without DOB since it buckets by
 * the forest-distance generation number rather than age. */
export function Pyramid({ data, onRowClick }: Props) {
  const rowH = 22;
  const gap = 6;
  const width = 460;
  const half = width / 2;
  const height = data.length * (rowH + gap);
  const max = Math.max(1, d3.max(data, (d) => Math.max(d.male, d.female)) ?? 1);
  const scale = d3
    .scaleLinear()
    .domain([0, max])
    .range([0, half - 60]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height}>
      <line x1={half} y1={0} x2={half} y2={height} stroke="var(--color-border)" strokeWidth={1} />
      {data.map((d, i) => {
        const y = i * (rowH + gap);
        const mW = scale(d.male);
        const fW = scale(d.female);
        return (
          <g
            key={d.generation}
            style={{ cursor: onRowClick ? "pointer" : "default" }}
            onClick={() => onRowClick?.(d.generation)}
          >
            <rect x={half - mW} y={y} width={mW} height={rowH} rx={4} fill="var(--color-male)" />
            <rect x={half} y={y} width={fW} height={rowH} rx={4} fill="var(--color-female)" />
            <text
              x={half}
              y={y + rowH / 2}
              dy={4}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={700}
              fill="var(--color-text)"
              style={{ pointerEvents: "none" }}
            >
              G{d.generation}
            </text>
            <text
              x={half - mW - 6}
              y={y + rowH / 2}
              dy={4}
              textAnchor="end"
              fontSize={10.5}
              fill="var(--color-muted)"
            >
              {d.male || ""}
            </text>
            <text
              x={half + fW + 6}
              y={y + rowH / 2}
              dy={4}
              fontSize={10.5}
              fill="var(--color-muted)"
            >
              {d.female || ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
