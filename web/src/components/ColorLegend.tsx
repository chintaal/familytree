import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Palette } from "lucide-react";
import type { ColorBy } from "../lib/viewPrefs.ts";
import type { FlowModel } from "../canvas/model.ts";
import { clusterColor, generationColor, sideColor, livingColor, genderHex } from "../lib/colors.ts";

interface Props {
  colorBy: ColorBy;
  model: FlowModel;
  maxGeneration: number;
}

interface Swatch {
  color: string;
  label: string;
  count?: number;
}

function buildSwatches(colorBy: ColorBy, model: FlowModel, maxGeneration: number): Swatch[] {
  if (colorBy === "gender") {
    return [
      { color: genderHex("M"), label: "Male" },
      { color: genderHex("F"), label: "Female" },
      { color: genderHex("U"), label: "Unknown" },
    ];
  }
  if (colorBy === "living") {
    return [
      { color: livingColor(true), label: "Living" },
      { color: livingColor(false), label: "Deceased" },
      { color: livingColor(null), label: "Unknown" },
    ];
  }
  if (colorBy === "family") {
    const counts = new Map<number, number>();
    for (const n of model.nodes) {
      const id = n.clusterId;
      if (id === undefined) continue;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return top.map(([id, count]) => ({ color: clusterColor(id), label: `Family ${id}`, count }));
  }
  if (colorBy === "side") {
    const counts = new Map<string, number>();
    for (const n of model.nodes) {
      const tag = n.side ?? "(none)";
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return top.map(([tag, count]) => ({
      color: sideColor(tag === "(none)" ? null : tag),
      label: tag,
      count,
    }));
  }
  // generation: continuous ramp, show a handful of stops
  const stops = Math.min(6, maxGeneration + 1);
  return Array.from({ length: stops }, (_, i) => {
    const gen = Math.round((i / Math.max(1, stops - 1)) * maxGeneration);
    return { color: generationColor(gen, maxGeneration), label: `Gen ${gen}` };
  });
}

const TITLES: Record<ColorBy, string> = {
  gender: "Gender",
  family: "Family (top 8)",
  generation: "Generation",
  side: "Branch tag",
  living: "Living status",
};

export function ColorLegend({ colorBy, model, maxGeneration }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const swatches = useMemo(
    () => buildSwatches(colorBy, model, maxGeneration),
    [colorBy, model, maxGeneration],
  );

  return (
    <div
      className="panel color-legend"
      style={{ position: "absolute", left: 16, bottom: 16, zIndex: 5 }}
    >
      <button type="button" className="color-legend__head" onClick={() => setCollapsed((c) => !c)}>
        <Palette size={13} strokeWidth={2} />
        <span>{TITLES[colorBy]}</span>
        {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>
      {!collapsed && (
        <div className="color-legend__body">
          {swatches.map((s) => (
            <div key={s.label} className="color-legend__row">
              <span className="color-legend__swatch" style={{ background: s.color }} />
              <span className="color-legend__label">{s.label}</span>
              {s.count !== undefined && <span className="color-legend__count">{s.count}</span>}
            </div>
          ))}
          {!swatches.length && <div className="color-legend__label">No data in view</div>}
        </div>
      )}
    </div>
  );
}
