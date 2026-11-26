/** Single source of truth for every URL the app generates. StudioHub owns the
 * canvas URL grammar: /?view=graph|tree|pedigree|grid|fan|sunburst|clusters
 * &focus=PID&side=TAG&cluster=ID&color=family&path=A..B */
export type StudioView = "graph" | "tree" | "pedigree" | "grid" | "fan" | "sunburst" | "clusters";

export interface StudioUrlOpts {
  view?: StudioView;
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
  if (opts.focus) params.set("focus", opts.focus);
  if (opts.side) params.set("side", opts.side);
  if (opts.cluster !== undefined) params.set("cluster", String(opts.cluster));
  if (opts.generation !== undefined) params.set("generation", String(opts.generation));
  if (opts.color) params.set("color", opts.color);
  if (opts.path) params.set("path", opts.path);
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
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
