import * as d3 from "d3";

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

interface Props {
  data: BarDatum[];
  color: string;
  onBarClick?: (d: BarDatum) => void;
}

/** Horizontal bar chart — plain SVG with d3 scales, no chart-library dependency. */
export function BarChart({ data, color, onBarClick }: Props) {
  const barH = 22;
  const gap = 8;
  const labelW = 100;
  const width = 420;
  const height = data.length * (barH + gap);
  const scale = d3
    .scaleLinear()
    .domain([0, Math.max(1, d3.max(data, (d) => d.value) ?? 1)])
    .range([0, width - labelW - 50]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height}>
      {data.map((d, i) => (
        <g
          key={d.label}
          transform={`translate(0, ${i * (barH + gap)})`}
          style={{ cursor: onBarClick ? "pointer" : "default" }}
          onClick={() => onBarClick?.(d)}
        >
          <text
            x={labelW - 8}
            y={barH / 2}
            dy={4}
            textAnchor="end"
            fontSize={11.5}
            fill="var(--color-muted)"
          >
            {d.label.length > 16 ? d.label.slice(0, 14) + "…" : d.label}
          </text>
          <rect
            x={labelW}
            y={0}
            width={Math.max(2, scale(d.value))}
            height={barH}
            rx={5}
            fill={d.color ?? color}
          />
          <text
            x={labelW + Math.max(2, scale(d.value)) + 8}
            y={barH / 2}
            dy={4}
            fontSize={11.5}
            fontWeight={700}
            fill="var(--color-text)"
          >
            {d.value}
          </text>
        </g>
      ))}
    </svg>
  );
}
