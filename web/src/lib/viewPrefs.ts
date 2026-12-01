import { createContext, useContext, useCallback, useMemo, useState, useEffect } from "react";
import {
  TREE_PRESET_IDS,
  TREE_PRESETS,
  type TreePreset,
  type TreePresetPrefs,
} from "./treePresets.ts";

export type NodeSize = "compact" | "normal" | "large";
export type NodeShape = "rounded" | "square" | "pill";
export type NodeFinish = "paper" | "tinted" | "outline";
export type ConnectorStyle = "elbow" | "curved" | "straight";
/** Vertical fan spread for enhanced tree layouts. */
export type TreeArc = "90" | "180" | "270" | "360";
/** Classic = original dagre layout; enhanced = binary tree with branch gaps & couples. */
export type TreeLayout = "classic" | "enhanced";
export type ColorBy = "gender" | "family" | "generation" | "side" | "living";

export interface ViewPrefs {
  nodeSize: NodeSize;
  nodeShape: NodeShape;
  nodeFinish: NodeFinish;
  connectorStyle: ConnectorStyle;
  treeChildConnection: "marriage" | "parents";
  showDates: boolean;
  showPortraits: boolean;
  showSubtitle: boolean;
  showMinimap: boolean;
  showGrid: boolean;
  /** Layout spacing multiplier (0.75 – 1.5). */
  spacing: number;
  /** Depth for the standalone pedigree. */
  treeDepth: number;
  treeViews: Record<TreePreset, TreePresetPrefs>;
  /** Pedigree layout engine. */
  treeLayout: TreeLayout;
  /** Extra gap between branching sides (paternal / maternal). 0 – 2. Enhanced layout only. */
  branchGap: number;
  /** Fan angle for enhanced tree layouts. */
  treeArc: TreeArc;
  /** Draw marriage bars between couples. Enhanced layout only. */
  showCouples: boolean;
  /** Dim everyone unrelated to the selected person. */
  highlightLineage: boolean;
  /** What determines each node's tint. */
  colorBy: ColorBy;
  /** Show the floating color legend. */
  showLegend: boolean;
}

export const NODE_SIZES: Record<NodeSize, { w: number; h: number }> = {
  compact: { w: 200, h: 96 },
  normal: { w: 252, h: 118 },
  large: { w: 308, h: 138 },
};

export const DEFAULT_VIEW_PREFS: ViewPrefs = {
  nodeSize: "normal",
  nodeShape: "rounded",
  nodeFinish: "paper",
  connectorStyle: "elbow",
  treeChildConnection: "marriage",
  showDates: true,
  showPortraits: true,
  showSubtitle: true,
  showMinimap: true,
  showGrid: true,
  spacing: 1,
  treeDepth: 6,
  treeViews: {
    branches: TREE_PRESETS.branches.defaults,
    hourglass: TREE_PRESETS.hourglass.defaults,
    descendants: TREE_PRESETS.descendants.defaults,
    ancestors: TREE_PRESETS.ancestors.defaults,
  },
  treeLayout: "classic",
  branchGap: 0.75,
  treeArc: "180",
  showCouples: true,
  highlightLineage: true,
  colorBy: "gender",
  showLegend: false,
};

const STORAGE_KEY = "ft-view-prefs";

function readTreePrefs(stored: Partial<TreePresetPrefs> | undefined, defaults: TreePresetPrefs) {
  const prefs = { ...defaults };
  for (const key of ["ancestorDepth", "descendantDepth"] as const) {
    const value = stored?.[key];
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 8)
      prefs[key] = value;
  }
  for (const key of ["showSpouses", "showSpouseBranches", "showCollateral"] as const) {
    const value = stored?.[key];
    if (typeof value === "boolean") prefs[key] = value;
  }
  const { direction, branchSpacing } = stored ?? {};
  if (direction === "TB" || direction === "LR") prefs.direction = direction;
  if (branchSpacing === "compact" || branchSpacing === "separated" || branchSpacing === "wide")
    prefs.branchSpacing = branchSpacing;
  return prefs;
}

function loadPrefs(): ViewPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VIEW_PREFS;
    const stored = JSON.parse(raw);
    const defaults = DEFAULT_VIEW_PREFS;
    const prefs = { ...defaults };
    for (const [key, value] of Object.entries(defaults)) {
      if (typeof value === "boolean" && typeof stored?.[key] === "boolean") {
        Object.assign(prefs, { [key]: stored[key] });
      }
    }
    for (const [key, options] of Object.entries({
      nodeSize: Object.keys(NODE_SIZES),
      nodeShape: ["rounded", "square", "pill"],
      nodeFinish: ["paper", "tinted", "outline"],
      connectorStyle: ["elbow", "curved", "straight"],
      treeChildConnection: ["marriage", "parents"],
      colorBy: ["gender", "family", "generation", "side", "living"],
      treeLayout: ["classic", "enhanced"],
      treeArc: ["90", "180", "270", "360"],
    })) {
      if (options.includes(stored?.[key])) Object.assign(prefs, { [key]: stored[key] });
    }
    for (const [key, [min, max]] of Object.entries({
      spacing: [0.75, 1.5],
      treeDepth: [2, 8],
      branchGap: [0, 2],
    })) {
      const n = stored?.[key];
      if (
        Number.isFinite(n) &&
        n >= min &&
        n <= max &&
        (!key.endsWith("Depth") || Number.isInteger(n))
      ) {
        Object.assign(prefs, { [key]: n });
      }
    }
    const legacyBranches = {
      ancestorDepth: stored?.treeAncestorDepth,
      descendantDepth: stored?.treeDescendantDepth ?? prefs.treeDepth,
      showCollateral: stored?.treeShowCollateral,
      showSpouses: stored?.treeShowSpouses,
      showSpouseBranches: stored?.treeShowSpouseBranches,
      direction: stored?.treeDirection,
      branchSpacing: stored?.treeBranchSpacing,
    };
    prefs.treeViews = { ...defaults.treeViews };
    for (const id of TREE_PRESET_IDS) {
      const values = stored?.treeViews?.[id] ?? (id === "branches" ? legacyBranches : undefined);
      prefs.treeViews[id] = readTreePrefs(values, defaults.treeViews[id]);
    }
    return prefs;
  } catch {
    return DEFAULT_VIEW_PREFS;
  }
}

export function useViewPrefsState() {
  const [prefs, setPrefsState] = useState<ViewPrefs>(loadPrefs);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Preferences still apply for this session when browser storage is unavailable.
    }
  }, [prefs]);

  const setPrefs = useCallback((patch: Partial<ViewPrefs>) => {
    setPrefsState((p) => ({ ...p, ...patch }));
  }, []);

  const setTreePrefs = useCallback((preset: TreePreset, patch: Partial<TreePresetPrefs>) => {
    setPrefsState((p) => ({
      ...p,
      treeViews: { ...p.treeViews, [preset]: { ...p.treeViews[preset], ...patch } },
    }));
  }, []);

  const resetPrefs = useCallback(() => setPrefsState(DEFAULT_VIEW_PREFS), []);

  const nodeDims = useMemo(() => {
    const base = NODE_SIZES[prefs.nodeSize];
    const extra = prefs.showDates ? 22 : 0;
    return { w: base.w, h: base.h + extra };
  }, [prefs.nodeSize, prefs.showDates]);

  return { prefs, setPrefs, setTreePrefs, resetPrefs, nodeDims };
}

export const ViewPrefsContext = createContext<ReturnType<typeof useViewPrefsState> | null>(null);

export function useViewPrefs() {
  const ctx = useContext(ViewPrefsContext);
  if (!ctx) throw new Error("useViewPrefs must be used within ViewPrefsProvider");
  return ctx;
}

/** Fallback when canvas is used outside Studio (e.g. Relate page). */
export function useViewPrefsOrDefault() {
  const ctx = useContext(ViewPrefsContext);
  const nodeDims = useMemo(() => {
    const base = NODE_SIZES[DEFAULT_VIEW_PREFS.nodeSize];
    const extra = DEFAULT_VIEW_PREFS.showDates ? 22 : 0;
    return { w: base.w, h: base.h + extra };
  }, []);
  if (ctx) return ctx;
  return {
    prefs: DEFAULT_VIEW_PREFS,
    setPrefs: () => {},
    setTreePrefs: () => {},
    resetPrefs: () => {},
    nodeDims,
  };
}
