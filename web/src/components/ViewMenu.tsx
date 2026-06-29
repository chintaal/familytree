import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useViewPrefs, type NodeSize, type ViewPrefs } from "../lib/viewPrefs.ts";
import { HoverTip } from "./HoverTip.tsx";

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="view-menu-row">
      <span>
        <span className="view-menu-label">{label}</span>
        {hint && <span className="view-menu-hint">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={"view-toggle" + (checked ? " on" : "")}
        onClick={() => onChange(!checked)}
      />
    </label>
  );
}

function RangeRow({ label, value, min, max, step, format, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <label className="view-menu-row view-menu-row-col">
      <span className="view-menu-range-head">
        <span className="view-menu-label">{label}</span>
        <span className="view-menu-value">{format(value)}</span>
      </span>
      <input type="range" className="view-range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function SegRow<K extends string>({ label, value, options, onChange }: {
  label: string; value: K;
  options: { id: K; label: string }[];
  onChange: (v: K) => void;
}) {
  return (
    <div className="view-menu-row view-menu-row-col">
      <span className="view-menu-label">{label}</span>
      <div className="seg" style={{ width: "100%" }}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={"seg-item" + (value === o.id ? " active" : "")}
            style={{ flex: 1, fontSize: 12 }}
            onClick={() => onChange(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ViewMenu({ showDepth }: { showDepth?: boolean }) {
  const { prefs, setPrefs, resetPrefs } = useViewPrefs();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const patch = (p: Partial<ViewPrefs>) => setPrefs(p);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <HoverTip title="View options" description="Adjust node appearance, layout spacing, and canvas display" side="bottom">
        <button
          type="button"
          className={"btn" + (open ? " active-view-btn" : "")}
          style={{ padding: "7px 11px", gap: 6 }}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <SlidersHorizontal size={16} strokeWidth={1.75} />
          <span style={{ fontSize: 13 }}>View</span>
        </button>
      </HoverTip>

      {open && (
        <div className="view-menu panel scale-in">
          <div className="view-menu-header">
            <span style={{ fontWeight: 700, fontSize: 13.5 }}>Tree view</span>
            <button type="button" className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 12 }} onClick={resetPrefs}>
              Reset
            </button>
          </div>

          <SegRow<NodeSize>
            label="Node size"
            value={prefs.nodeSize}
            options={[
              { id: "compact", label: "Compact" },
              { id: "normal", label: "Normal" },
              { id: "large", label: "Large" },
            ]}
            onChange={(nodeSize) => patch({ nodeSize })}
          />

          <Toggle label="Birth & death dates" checked={prefs.showDates} onChange={(showDates) => patch({ showDates })} />
          <Toggle label="Spouse & details" hint="Subtitle under the name" checked={prefs.showSubtitle} onChange={(showSubtitle) => patch({ showSubtitle })} />
          <Toggle label="Background grid" checked={prefs.showGrid} onChange={(showGrid) => patch({ showGrid })} />
          <Toggle label="Minimap" checked={prefs.showMinimap} onChange={(showMinimap) => patch({ showMinimap })} />

          <RangeRow
            label="Layout spacing"
            value={prefs.spacing}
            min={0.75}
            max={1.5}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(spacing) => patch({ spacing })}
          />

          {showDepth && (
            <RangeRow
              label="Tree depth"
              value={prefs.treeDepth}
              min={2}
              max={8}
              step={1}
              format={(v) => `${v} gen`}
              onChange={(treeDepth) => patch({ treeDepth })}
            />
          )}
        </div>
      )}
    </div>
  );
}
