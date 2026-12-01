import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Modal } from "./Modal.tsx";
import { SlidersHorizontal } from "lucide-react";
import {
  useViewPrefs,
  type NodeSize,
  type TreeArc,
  type TreeLayout,
  type ColorBy,
} from "../lib/viewPrefs.ts";
import { HoverTip } from "./HoverTip.tsx";
import { TREE_PRESETS, type TreePreset, type TreePresetPrefs } from "../lib/treePresets.ts";

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="view-menu-row">
      <span>
        <span className="view-menu-label">{label}</span>
        {hint && <span className="view-menu-hint">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        className={"view-toggle" + (checked ? " on" : "")}
        onClick={() => onChange(!checked)}
      />
    </label>
  );
}

function RangeRow({
  label,
  hint,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="view-menu-row view-menu-row-col">
      <span className="view-menu-range-head">
        <span>
          <span className="view-menu-label">{label}</span>
          {hint && <span className="view-menu-hint">{hint}</span>}
        </span>
        <span className="view-menu-value">{format(value)}</span>
      </span>
      <input
        type="range"
        className="view-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function SegRow<K extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: K;
  options: { id: K; label: string }[];
  onChange: (v: K) => void;
}) {
  return (
    <div className="view-menu-row view-menu-row-col">
      <span className="view-menu-label">{label}</span>
      {hint && <span className="view-menu-hint">{hint}</span>}
      <div className="seg" role="group" aria-label={label} style={{ width: "100%" }}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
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

export function ViewMenu({
  showDepth,
  treePreset,
}: {
  showDepth?: boolean;
  treePreset?: TreePreset;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <HoverTip
        title="View options"
        description="Adjust node appearance, layout spacing, and canvas display"
        side="bottom"
      >
        <button
          type="button"
          className={"btn" + (open ? " active-view-btn" : "")}
          style={{ padding: "7px 11px", gap: 6 }}
          aria-haspopup="dialog"
          aria-label="Chart settings"
          onClick={() => setOpen((o) => !o)}
        >
          <SlidersHorizontal size={16} strokeWidth={1.75} />
          <span style={{ fontSize: 13 }}>Settings</span>
        </button>
      </HoverTip>

      {open && (
        <ChartSettings
          showDepth={showDepth}
          treePreset={treePreset}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export function ChartSettings({
  showDepth,
  treePreset,
  onClose,
}: {
  showDepth?: boolean;
  treePreset?: TreePreset;
  onClose: () => void;
}) {
  const { prefs, setPrefs: patch, setTreePrefs, resetPrefs } = useViewPrefs();
  const tree = prefs.treeViews[treePreset ?? "branches"];
  const patchTree = (values: Partial<TreePresetPrefs>) => {
    if (treePreset) setTreePrefs(treePreset, values);
  };
  const [params, setParams] = useSearchParams();
  function syncColor(color: ColorBy) {
    if (!params.has("color")) return;
    const next = new URLSearchParams(params);
    next.set("color", color);
    setParams(next, { replace: true });
  }
  const [section, setSection] = useState(treePreset ? "Family branches" : "Person cards");
  const sections = ["Person cards", "Canvas", "Layout"];
  if (treePreset) sections.unshift("Family branches");
  return (
    <Modal className="chart-settings" titleId="chart-settings-title" onClose={onClose}>
      <div className="dialog-heading">
        <h2 id="chart-settings-title">Chart settings</h2>
        <button className="btn" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="view-menu-hint">Changes apply immediately and are saved in this browser.</p>
      <div className="seg settings-sections" role="group" aria-label="Settings sections">
        {sections.map((name) => (
          <button
            key={name}
            className={"seg-item" + (section === name ? " active" : "")}
            aria-pressed={section === name}
            onClick={() => setSection(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <section className="chart-settings-body" aria-label={section}>
        {section === "Family branches" && treePreset && (
          <>
            <p className="view-menu-hint">
              Branch and layout settings are saved separately for {TREE_PRESETS[treePreset].label}.
            </p>
            <Toggle
              label="Show spouses"
              hint="Show cards for recorded spouses and partners."
              checked={tree.showSpouses}
              onChange={(showSpouses) => patchTree({ showSpouses })}
            />
            {tree.showSpouses && (
              <Toggle
                label="Show spouses’ family branches"
                hint="Include the ancestors, descendants, and relatives of each partner of the focus person."
                checked={tree.showSpouseBranches}
                onChange={(showSpouseBranches) => patchTree({ showSpouseBranches })}
              />
            )}
            <RangeRow
              label="Ancestor generations"
              value={tree.ancestorDepth}
              min={0}
              max={8}
              step={1}
              format={(v) => (v === 0 ? "Hidden" : String(v))}
              onChange={(ancestorDepth) => patchTree({ ancestorDepth })}
            />
            <RangeRow
              label="Descendant generations"
              value={tree.descendantDepth}
              min={0}
              max={8}
              step={1}
              format={(v) => (v === 0 ? "Hidden" : String(v))}
              onChange={(descendantDepth) => patchTree({ descendantDepth })}
            />
            {tree.ancestorDepth > 0 && (
              <Toggle
                label="Show siblings and cousins"
                hint="One ancestor generation includes siblings; two adds first cousins. More generations reach farther."
                checked={tree.showCollateral}
                onChange={(showCollateral) => patchTree({ showCollateral })}
              />
            )}
          </>
        )}
        {section === "Person cards" && (
          <>
            <Toggle
              label="Show portraits"
              hint="Use the portrait selected in each person’s photos."
              checked={prefs.showPortraits}
              onChange={(showPortraits) => patch({ showPortraits })}
            />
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

            <SegRow
              label="Card shape"
              value={prefs.nodeShape}
              options={[
                { id: "rounded", label: "Rounded" },
                { id: "square", label: "Square corners" },
                { id: "pill", label: "Pill" },
              ]}
              onChange={(nodeShape) => patch({ nodeShape })}
            />
            <SegRow
              label="Card finish"
              value={prefs.nodeFinish}
              options={[
                { id: "paper", label: "Paper" },
                { id: "tinted", label: "Tinted" },
                { id: "outline", label: "Outline" },
              ]}
              onChange={(nodeFinish) => patch({ nodeFinish })}
            />

            <SegRow<ColorBy>
              label="Color by"
              value={prefs.colorBy}
              options={[
                { id: "gender", label: "Gender" },
                { id: "family", label: "Family" },
                { id: "generation", label: "Gen" },
                { id: "side", label: "Branch" },
                { id: "living", label: "Living" },
              ]}
              onChange={(colorBy) => {
                patch({ colorBy });
                syncColor(colorBy);
              }}
            />
            <Toggle
              label="Birth & death dates"
              checked={prefs.showDates}
              onChange={(showDates) => patch({ showDates })}
            />
            <Toggle
              label="Spouse & details"
              hint="Subtitle under the name"
              checked={prefs.showSubtitle}
              onChange={(showSubtitle) => patch({ showSubtitle })}
            />
          </>
        )}
        {section === "Canvas" && (
          <>
            <Toggle
              label="Show legend"
              checked={prefs.showLegend}
              onChange={(showLegend) => patch({ showLegend })}
            />
            <Toggle
              label="Background grid"
              checked={prefs.showGrid}
              onChange={(showGrid) => patch({ showGrid })}
            />
            <Toggle
              label="Minimap"
              checked={prefs.showMinimap}
              onChange={(showMinimap) => patch({ showMinimap })}
            />
            <Toggle
              label="Highlight lineage"
              hint="Dim people unrelated to the selection"
              checked={prefs.highlightLineage}
              onChange={(highlightLineage) => patch({ highlightLineage })}
            />
          </>
        )}
        {section === "Layout" && (
          <>
            {treePreset && (
              <>
                <SegRow
                  label="Branch spacing"
                  hint="Separated and Wide give each family branch its own space across generations."
                  value={tree.branchSpacing}
                  options={[
                    { id: "compact", label: "Compact" },
                    { id: "separated", label: "Separated" },
                    { id: "wide", label: "Wide" },
                  ]}
                  onChange={(branchSpacing) => patchTree({ branchSpacing })}
                />
                <SegRow
                  label="Direction"
                  value={tree.direction}
                  options={[
                    { id: "TB", label: "Top to bottom" },
                    { id: "LR", label: "Left to right" },
                  ]}
                  onChange={(direction) => patchTree({ direction })}
                />
                <SegRow
                  label="Connect children to"
                  hint="Use one link from the marriage line when both parents have a visible marriage, or draw a link to each parent."
                  value={prefs.treeChildConnection}
                  options={[
                    { id: "marriage", label: "Marriage line" },
                    { id: "parents", label: "Each parent" },
                  ]}
                  onChange={(treeChildConnection) => patch({ treeChildConnection })}
                />
              </>
            )}
            <SegRow
              label="Parent connectors"
              value={prefs.connectorStyle}
              options={[
                { id: "elbow", label: "Elbow" },
                { id: "curved", label: "Curved" },
                { id: "straight", label: "Straight" },
              ]}
              onChange={(connectorStyle) => patch({ connectorStyle })}
            />
            <RangeRow
              label="Layout spacing"
              value={prefs.spacing}
              min={0.75}
              max={1.5}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(spacing) => patch({ spacing })}
            />

            {showDepth && !treePreset && (
              <>
                <RangeRow
                  label="Tree depth"
                  value={prefs.treeDepth}
                  min={2}
                  max={8}
                  step={1}
                  format={(v) => `${v} gen`}
                  onChange={(treeDepth) => patch({ treeDepth })}
                />

                <SegRow<TreeLayout>
                  label="Layout style"
                  value={prefs.treeLayout}
                  options={[
                    { id: "classic", label: "Classic" },
                    { id: "enhanced", label: "Enhanced" },
                  ]}
                  onChange={(treeLayout) => patch({ treeLayout })}
                />

                {prefs.treeLayout === "enhanced" && (
                  <>
                    <RangeRow
                      label="Branch gap"
                      hint="Extra space between paternal & maternal sides"
                      value={prefs.branchGap}
                      min={0}
                      max={2}
                      step={0.05}
                      format={(v) => (v === 0 ? "None" : `${Math.round(v * 100)}%`)}
                      onChange={(branchGap) => patch({ branchGap })}
                    />

                    <SegRow<TreeArc>
                      label="Tree spread"
                      value={prefs.treeArc}
                      options={[
                        { id: "90", label: "90°" },
                        { id: "180", label: "180°" },
                        { id: "270", label: "270°" },
                        { id: "360", label: "Circle" },
                      ]}
                      onChange={(treeArc) => patch({ treeArc })}
                    />

                    <Toggle
                      label="Couple bars"
                      hint="Marriage connector between partners"
                      checked={prefs.showCouples}
                      onChange={(showCouples) => patch({ showCouples })}
                    />
                  </>
                )}
              </>
            )}
          </>
        )}
      </section>
      <button
        className="btn btn-ghost"
        onClick={() => {
          resetPrefs();
          syncColor("gender");
        }}
      >
        Restore chart defaults
      </button>
    </Modal>
  );
}
