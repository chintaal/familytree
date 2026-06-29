import { createContext, useContext, useCallback, useMemo, useState, useEffect } from "react";

export type NodeSize = "compact" | "normal" | "large";

export interface ViewPrefs {
  nodeSize: NodeSize;
  showDates: boolean;
  showSubtitle: boolean;
  showMinimap: boolean;
  showGrid: boolean;
  /** Layout spacing multiplier (0.75 – 1.5). */
  spacing: number;
  /** Descendant / ancestor depth for tree & pedigree views. */
  treeDepth: number;
}

export const NODE_SIZES: Record<NodeSize, { w: number; h: number }> = {
  compact: { w: 200, h: 96 },
  normal: { w: 252, h: 118 },
  large: { w: 308, h: 138 },
};

export const DEFAULT_VIEW_PREFS: ViewPrefs = {
  nodeSize: "normal",
  showDates: true,
  showSubtitle: true,
  showMinimap: true,
  showGrid: true,
  spacing: 1,
  treeDepth: 6,
};

const STORAGE_KEY = "ft-view-prefs";

function loadPrefs(): ViewPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VIEW_PREFS;
    return { ...DEFAULT_VIEW_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VIEW_PREFS;
  }
}

export function useViewPrefsState() {
  const [prefs, setPrefsState] = useState<ViewPrefs>(loadPrefs);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs]);

  const setPrefs = useCallback((patch: Partial<ViewPrefs>) => {
    setPrefsState((p) => ({ ...p, ...patch }));
  }, []);

  const resetPrefs = useCallback(() => setPrefsState(DEFAULT_VIEW_PREFS), []);

  const nodeDims = useMemo(() => {
    const base = NODE_SIZES[prefs.nodeSize];
    const extra = prefs.showDates ? 22 : 0;
    return { w: base.w, h: base.h + extra };
  }, [prefs.nodeSize, prefs.showDates]);

  return { prefs, setPrefs, resetPrefs, nodeDims };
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
    resetPrefs: () => {},
    nodeDims,
  };
}
