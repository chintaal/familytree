import * as d3 from "d3";

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface Props {
  data: DonutSlice[];
  size?: number;
  centerLabel?: string;
  centerValue?: string | number;
}

export function Donut({ data, size = 140, centerLabel, centerValue }: Props) {
  const r = size / 2;
  const pie = d3
    .pie<DonutSlice>()
    .value((d) => d.value)
    .sort(null);
  const arcGen = d3
    .arc<d3.PieArcDatum<DonutSlice>>()
    .innerRadius(r * 0.62)
    .outerRadius(r - 2);
  const arcs = pie(data.filter((d) => d.value > 0));

  return (
    <svg viewBox={`${-r} ${-r} ${size} ${size}`} width={size} height={size}>
      {arcs.map((a) => (
        <path
          key={a.data.label}
          d={arcGen(a) ?? undefined}
          fill={a.data.color}
          stroke="var(--color-bg)"
          strokeWidth={1.5}
        />
      ))}
      {centerValue !== undefined && (
        <text textAnchor="middle" dy={-2} fontSize={20} fontWeight={800} fill="var(--color-text)">
          {centerValue}
        </text>
      )}
      {centerLabel && (
        <text textAnchor="middle" dy={16} fontSize={10.5} fill="var(--color-muted)">
          {centerLabel}
        </text>
      )}
    </svg>
  );
}
