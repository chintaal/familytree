import { TREE_PRESET_IDS, type TreePreset } from "./treePresets.ts";

/** Single source of truth for every URL the app generates. */
export type StudioView = "graph" | "tree" | "pedigree" | "grid";

export interface StudioUrlOpts {
  view?: StudioView;
  treePreset?: TreePreset;
  focus?: string;
  side?: string;
  cluster?: number | string;
  generation?: number;
  color?: string;
  path?: string; // "A..B"
}

export function studioUrl(opts: StudioUrlOpts = {}): string {
  const params = new URLSearchParams();
  if (opts.view) params.set("view", opts.view);
  if (opts.treePreset && opts.treePreset !== "branches") params.set("tree", opts.treePreset);
  if (opts.focus) params.set("focus", opts.focus);
  if (opts.side) params.set("side", opts.side);
  if (opts.cluster !== undefined) params.set("cluster", String(opts.cluster));
  if (opts.generation !== undefined) params.set("generation", String(opts.generation));
  if (opts.color) params.set("color", opts.color);
  if (opts.path) params.set("path", opts.path);
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

export function readStudioView(params: URLSearchParams): StudioView {
  const view = params.get("view");
  if (view === "fan" || view === "sunburst") return "tree";
  if (view === "tree" || view === "pedigree" || view === "grid") return view;
  return "graph";
}

export function readTreePreset(params: URLSearchParams): TreePreset {
  const preset = TREE_PRESET_IDS.find((id) => id === params.get("tree"));
  if (preset) return preset;
  const view = params.get("view");
  if (view === "fan") return "ancestors";
  if (view === "sunburst") return "descendants";
  return "branches";
}

export function personUrl(pid: string): string {
  return `/person/${pid}`;
}

export function relateUrl(a?: string, b?: string): string {
  if (!a && !b) return "/path";
  const params = new URLSearchParams();
  if (a) params.set("from", a);
  if (b) params.set("to", b);
  return `/path?${params.toString()}`;
}

export function cousinsUrl(pid: string): string {
  return `/cousins/${pid}`;
}

/** Focus + pivot in one call — the canvas re-roots tree/pedigree at `pid`. */
export function focusInView(pid: string, view: StudioView): string {
  return studioUrl({ view, focus: pid });
}

export function pathInView(a: string, b: string, view: StudioView, focus?: string): string {
  return studioUrl({ view, focus: focus ?? a, path: `${a}..${b}` });
}
