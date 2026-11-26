import { useCallback, useEffect, useMemo, useRef, useState, Suspense, lazy } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import type { Person, Stats, ClusterSummary } from "@ft/shared";
import { exportStage } from "../lib/chartExport.ts";
import { QueryError } from "../components/QueryState.tsx";
import { api } from "../lib/api.ts";
import { genderColor, initials } from "../lib/format.ts";
import { useViewPrefsState, ViewPrefsContext, type ColorBy } from "../lib/viewPrefs.ts";
import { useShortcut } from "../lib/shortcuts.ts";
import { personUrl, relateUrl, studioUrl } from "../lib/links.ts";
import { getRecentFocus, pushRecentFocus, type RecentFocusEntry } from "../lib/recentFocus.ts";
import { FamilyCanvas } from "../canvas/FamilyCanvas.tsx";
import {
  fromGraph,
  fromTree,
  fromAncestors,
  enrichWithIndex,
  applyPathRoles,
  pathFocusSet,
  findPeakPid,
  type FlowModel,
  type PersonIndexMap,
} from "../canvas/model.ts";
import { Inspector } from "../components/Inspector.tsx";
import { Icon, type AppIconName } from "../components/icons.tsx";
import { HoverTip } from "../components/HoverTip.tsx";
import { ViewMenu } from "../components/ViewMenu.tsx";
import { PersonPicker } from "../components/PersonPicker.tsx";
import { OnboardingHints } from "../components/OnboardingHints.tsx";
import { EmptyState } from "../components/EmptyState.tsx";

const FanChart = lazy(() => import("../viz/FanChart.tsx").then((m) => ({ default: m.FanChart })));
const Sunburst = lazy(() => import("../viz/Sunburst.tsx").then((m) => ({ default: m.Sunburst })));
const ClusterGalaxy = lazy(() =>
  import("../viz/ClusterGalaxy.tsx").then((m) => ({ default: m.ClusterGalaxy })),
);

type View = "graph" | "tree" | "pedigree" | "grid" | "fan" | "sunburst" | "clusters";
const EMPTY: FlowModel = { nodes: [], edges: [] };
const VIEWS: { id: View; label: string; icon: AppIconName; description: string }[] = [
  {
    id: "graph",
    label: "Graph",
    icon: "graph",
    description: "Explore family connections across branches",
  },
  {
    id: "tree",
    label: "Tree",
    icon: "tree",
    description: "Descendant tree rooted at a chosen person",
  },
  {
    id: "pedigree",
    label: "Pedigree",
    icon: "pedigree",
    description: "Ancestor chart showing parents and grandparents",
  },
  {
    id: "grid",
    label: "Grid",
    icon: "grid",
    description: "Searchable table of all family members",
  },
  { id: "fan", label: "Fan", icon: "fan", description: "Radial ancestor fan chart" },
  {
    id: "sunburst",
    label: "Sunburst",
    icon: "sunburst",
    description: "Zoomable descendant sunburst",
  },
  {
    id: "clusters",
    label: "Galaxy",
    icon: "clusters",
    description: "Every family in the forest, sized by member count",
  },
];
const CANVAS_VIEWS = new Set<View>(["graph", "tree", "pedigree"]);
const COLOR_CYCLE: ColorBy[] = ["gender", "family", "generation", "side", "living"];

export function StudioHub() {
  const navigate = useNavigate();
  const viewPrefsState = useViewPrefsState();
  const { prefs, setPrefs } = viewPrefsState;
  const [params, setParams] = useSearchParams();
  const [selectedPid, setSelectedPid] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const chartStage = useRef<HTMLDivElement>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const statsQuery = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const peopleQuery = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const { data: stats } = statsQuery;
  const { data: persons } = peopleQuery;
  const personMap = useMemo(() => new Map((persons ?? []).map((p) => [p.pid, p])), [persons]);
  const { data: personIndexRows } = useQuery({
    queryKey: ["person-index"],
    queryFn: api.personIndex,
    staleTime: 5 * 60 * 1000,
  });
  const personIndex = useMemo<PersonIndexMap>(
    () =>
      new Map(
        (personIndexRows ?? []).map((r) => [
          r.pid,
          { generation: r.generation, clusterId: r.clusterId },
        ]),
      ),
    [personIndexRows],
  );
  // "(none)" is a synthetic label for unsided people; the graph endpoint can't isolate it.
  const branches = useMemo(
    () => (stats?.bySide ?? []).filter((s) => s.side && s.side !== "(none)"),
    [stats],
  );

  // View state lives in the URL: refresh, back/forward, and deep links all keep their place.
  const viewParam = params.get("view") as View | null;
  const view: View = viewParam && VIEWS.some((v) => v.id === viewParam) ? viewParam : "graph";
  const side =
    params.get("side") ||
    (view === "graph" && !params.get("cluster") ? branches[0]?.side : "") ||
    "";
  const clusterParam = params.get("cluster") ?? "";
  const focusParam = params.get("focus") ?? "";
  const focusPid = focusParam || persons?.[0]?.pid || "";
  const isLanding = [...params.keys()].length === 0;
  const pathParam = params.get("path") ?? "";
  const [pathA, pathB] = pathParam.includes("..") ? pathParam.split("..") : ["", ""];
  const colorParam = params.get("color") as ColorBy | null;

  const patchParams = useCallback(
    (patch: Record<string, string>, replace = false) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v) next.set(k, v);
            else next.delete(k);
          }
          return next;
        },
        { replace },
      );
    },
    [setParams],
  );

  const setView = useCallback((v: View) => patchParams({ view: v }), [patchParams]);
  const setSide = useCallback(
    (s: string) => patchParams({ view: "graph", side: s }, true),
    [patchParams],
  );

  const processedFocus = useRef<string | null>(null);
  const focusTree = useCallback(
    (pid: string) => {
      processedFocus.current = pid;
      setCreating(false);
      setSelectedPid(pid);
      patchParams({ view: "tree", focus: pid });
    },
    [patchParams],
  );
  const focusPed = useCallback(
    (pid: string) => {
      processedFocus.current = pid;
      setCreating(false);
      setSelectedPid(pid);
      patchParams({ view: "pedigree", focus: pid });
    },
    [patchParams],
  );
  const focusGraph = useCallback(
    (pid: string) => {
      processedFocus.current = pid;
      setCreating(false);
      setSelectedPid(pid);
      patchParams({ view: "graph", focus: pid });
    },
    [patchParams],
  );
  const selectPid = useCallback((pid: string | null) => {
    setCreating(false);
    setSelectedPid(pid);
  }, []);

  // consume ?new=1 from the shell / command palette
  useEffect(() => {
    if (params.get("new") === "1") {
      setCreating(true);
      setSelectedPid(null);
      patchParams({ new: "" }, true);
    }
  }, [params, patchParams]);

  // when the focused person changes (palette deep link, re-root), select them
  // and align the graph branch — once per focus value, after people load
  useEffect(() => {
    if (!focusParam || !personMap.size) return;
    if (processedFocus.current === focusParam) return;
    processedFocus.current = focusParam;
    setCreating(false);
    setSelectedPid(focusParam);
    const p = personMap.get(focusParam);
    if (p) pushRecentFocus(focusParam, p.name);
    if (p?.whoseSide && p.whoseSide !== side) patchParams({ side: p.whoseSide }, true);
  }, [focusParam, personMap, side, patchParams]);

  // relatives of the current selection — powers arrow-key navigation below
  const { data: selRelatives } = useQuery({
    queryKey: ["relatives", selectedPid],
    queryFn: () => api.relatives(selectedPid!),
    enabled: !!selectedPid,
  });

  // Deep-link color mode: /?color=family (and keep prefs in sync when the URL changes).
  useEffect(() => {
    if (colorParam && COLOR_CYCLE.includes(colorParam) && colorParam !== prefs.colorBy) {
      setPrefs({ colorBy: colorParam });
    }
  }, [colorParam, prefs.colorBy, setPrefs]);

  useShortcut(
    "Studio",
    "escape",
    "Close inspector",
    () => {
      setSelectedPid(null);
      setCreating(false);
    },
    [],
  );
  useShortcut("Studio", "1", "Graph view", () => setView("graph"), [setView]);
  useShortcut("Studio", "2", "Tree view", () => setView("tree"), [setView]);
  useShortcut("Studio", "3", "Pedigree view", () => setView("pedigree"), [setView]);
  useShortcut("Studio", "4", "Grid view", () => setView("grid"), [setView]);
  useShortcut("Studio", "5", "Fan chart", () => setView("fan"), [setView]);
  useShortcut("Studio", "6", "Sunburst", () => setView("sunburst"), [setView]);
  useShortcut("Studio", "7", "Family galaxy", () => setView("clusters"), [setView]);
  useShortcut(
    "Studio",
    "f",
    "Center on selection",
    () => {
      if (selectedPid) patchParams({ focus: selectedPid }, true);
    },
    [selectedPid, patchParams],
  );
  useShortcut(
    "Studio",
    "e",
    "Edit selected person",
    () => {
      if (selectedPid) navigate(`${personUrl(selectedPid)}?edit=1`);
    },
    [selectedPid, navigate],
  );
  useShortcut(
    "Studio",
    "t",
    "Pivot selection to tree",
    () => {
      if (selectedPid) focusTree(selectedPid);
    },
    [selectedPid, focusTree],
  );
  useShortcut(
    "Studio",
    "p",
    "Pivot selection to pedigree",
    () => {
      if (selectedPid) focusPed(selectedPid);
    },
    [selectedPid, focusPed],
  );
  useShortcut(
    "Studio",
    "g",
    "Pivot selection to graph",
    () => {
      if (selectedPid) focusGraph(selectedPid);
    },
    [selectedPid, focusGraph],
  );
  useShortcut(
    "Studio",
    "r",
    "Relate selection to…",
    () => navigate(relateUrl(selectedPid ?? undefined)),
    [selectedPid, navigate],
  );
  useShortcut(
    "Studio",
    "c",
    "Cycle color-by",
    () => {
      const i = COLOR_CYCLE.indexOf(prefs.colorBy);
      const next = COLOR_CYCLE[(i + 1) % COLOR_CYCLE.length];
      setPrefs({ colorBy: next });
      patchParams({ color: next === "gender" ? "" : next }, true);
    },
    [prefs.colorBy, setPrefs, patchParams],
  );
  useShortcut("Studio", "l", "Toggle legend", () => setPrefs({ showLegend: !prefs.showLegend }), [
    prefs.showLegend,
    setPrefs,
  ]);
  useShortcut(
    "Studio",
    "[",
    "Decrease tree depth",
    () => setPrefs({ treeDepth: Math.max(2, prefs.treeDepth - 1) }),
    [prefs.treeDepth, setPrefs],
  );
  useShortcut(
    "Studio",
    "]",
    "Increase tree depth",
    () => setPrefs({ treeDepth: Math.min(8, prefs.treeDepth + 1) }),
    [prefs.treeDepth, setPrefs],
  );
  useShortcut(
    "Studio",
    "arrowup",
    "Go to father",
    () => {
      if (selRelatives?.father) selectPid(selRelatives.father.pid);
    },
    [selRelatives, selectPid],
  );
  useShortcut(
    "Studio",
    "shift+arrowup",
    "Go to mother",
    () => {
      if (selRelatives?.mother) selectPid(selRelatives.mother.pid);
    },
    [selRelatives, selectPid],
  );
  useShortcut(
    "Studio",
    "arrowdown",
    "Go to first child",
    () => {
      if (selRelatives?.children.length) selectPid(selRelatives.children[0].pid);
    },
    [selRelatives, selectPid],
  );
  useShortcut(
    "Studio",
    "arrowleft",
    "Previous sibling",
    () => {
      if (!selRelatives?.siblings.length) return;
      const idx = selRelatives.siblings.findIndex((s) => s.pid === selectedPid);
      selectPid(selRelatives.siblings[(idx <= 0 ? selRelatives.siblings.length : idx) - 1].pid);
    },
    [selRelatives, selectedPid, selectPid],
  );
  useShortcut(
    "Studio",
    "arrowright",
    "Next sibling",
    () => {
      if (!selRelatives?.siblings.length) return;
      const idx = selRelatives.siblings.findIndex((s) => s.pid === selectedPid);
      selectPid(selRelatives.siblings[(idx + 1) % selRelatives.siblings.length].pid);
    },
    [selRelatives, selectedPid, selectPid],
  );

  const graphQ = useQuery({
    queryKey: ["graph", side, clusterParam],
    queryFn: () =>
      api.graph({
        side: side || undefined,
        cluster: clusterParam ? Number(clusterParam) : undefined,
      }),
    enabled: view === "graph" && (!!side || !!clusterParam),
  });
  const treeQ = useQuery({
    queryKey: ["tree", focusPid, prefs.treeDepth],
    queryFn: () => api.tree(focusPid, prefs.treeDepth),
    enabled: (view === "tree" || view === "sunburst") && !!focusPid,
  });
  const pedQ = useQuery({
    queryKey: ["ancestors", focusPid, prefs.treeDepth],
    queryFn: () => api.ancestors(focusPid, prefs.treeDepth),
    enabled: (view === "pedigree" || view === "fan") && !!focusPid,
  });
  const clustersQ = useQuery({
    queryKey: ["clusters"],
    queryFn: api.clusters,
    enabled: view === "clusters" || isLanding,
  });
  const relQ = useQuery({
    queryKey: ["rel", pathA, pathB],
    queryFn: () => api.relationship(pathA, pathB),
    enabled: !!pathA && !!pathB,
  });
  const pathPids = useMemo(
    () => (relQ.data?.found ? relQ.data.path.map((s) => s.pid) : []),
    [relQ.data],
  );

  // tree/pedigree: re-center on the common ancestor the first time a path appears
  const processedPath = useRef<string>("");
  useEffect(() => {
    if (!pathParam || !relQ.data?.found) return;
    if (processedPath.current === pathParam) return;
    processedPath.current = pathParam;
    if (view === "tree" || view === "pedigree") {
      const peak = findPeakPid(relQ.data.path);
      if (peak && peak !== focusParam) {
        processedFocus.current = peak; // avoid the focus-align effect fighting this
        patchParams({ focus: peak }, true);
      }
    }
  }, [pathParam, relQ.data, view, focusParam, patchParams]);

  const relate = useCallback(
    (a: string, b: string) => patchParams({ path: `${a}..${b}` }),
    [patchParams],
  );
  const personNames = useMemo(
    () => new Map((persons ?? []).map((p) => [p.pid, p.name])),
    [persons],
  );
  const onSelectCluster = useCallback(
    (id: number) => patchParams({ view: "graph", cluster: String(id), side: "" }),
    [patchParams],
  );

  const model = useMemo<FlowModel>(() => {
    let m: FlowModel;
    if (view === "graph") m = graphQ.data ? fromGraph(graphQ.data) : EMPTY;
    else if (view === "tree")
      m = treeQ.data ? fromTree(treeQ.data, prefs.treeLayout === "enhanced") : EMPTY;
    else if (view === "pedigree") m = pedQ.data ? fromAncestors(pedQ.data) : EMPTY;
    else return EMPTY;

    if (personIndex.size) m = enrichWithIndex(m, personIndex);

    if (personMap.size) {
      m = {
        ...m,
        nodes: m.nodes.map((n) => {
          const p = personMap.get(n.id);
          if (!p) return n;
          return {
            ...n,
            dob: n.dob ?? p.dob,
            alive: n.alive ?? p.alive,
          };
        }),
      };
    }

    if (pathPids.length && pathA && pathB) m = applyPathRoles(m, pathPids, pathA, pathB);
    return m;
  }, [
    view,
    graphQ.data,
    treeQ.data,
    pedQ.data,
    personMap,
    personIndex,
    prefs.treeLayout,
    pathPids,
    pathA,
    pathB,
  ]);

  const pathFocus = useMemo(
    () => (pathPids.length ? pathFocusSet(model, pathPids) : null),
    [model, pathPids],
  );

  const dir = view === "pedigree" ? "LR" : "TB";
  const busy =
    (view === "graph" && graphQ.isFetching) ||
    (view === "tree" && treeQ.isFetching) ||
    (view === "pedigree" && pedQ.isFetching);
  const rootPerson = personMap.get(focusPid);
  const rootName = rootPerson?.name ?? focusPid;
  const reRoot = view === "pedigree" ? focusPed : focusTree;
  const exportName = (view === "graph" ? `graph-${side || "all"}` : `${view}-${rootName}`)
    .replace(/[^\w-]+/g, "_")
    .toLowerCase();

  const hint =
    view === "grid"
      ? "Click a row to inspect · double-click for descendant tree · click headers to sort"
      : view === "pedigree"
        ? "Click a node to inspect · double-click to re-root the pedigree · shift-click a second node to relate them"
        : "Click a node to inspect · double-click to grow a tree from it · shift-click a second node to relate them";

  const loadError =
    statsQuery.error ||
    peopleQuery.error ||
    graphQ.error ||
    treeQ.error ||
    pedQ.error ||
    clustersQ.error;
  if (loadError)
    return (
      <QueryError
        error={loadError}
        retry={() => {
          statsQuery.refetch();
          peopleQuery.refetch();
          if (view === "graph") graphQ.refetch();
          if (view === "tree" || view === "sunburst") treeQ.refetch();
          if (view === "pedigree" || view === "fan") pedQ.refetch();
          if (view === "clusters" || isLanding) clustersQ.refetch();
        }}
      />
    );
  return (
    <ViewPrefsContext.Provider value={viewPrefsState}>
      <div
        style={{
          position: "relative",
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {isLanding && (
          <StudioLanding
            stats={stats}
            clusters={clustersQ.data}
            onSelectCluster={onSelectCluster}
            onFocus={(pid) => patchParams({ focus: pid })}
            personNames={personNames}
          />
        )}
        {!isLanding && (
          <>
            {/* Toolbar stays above the stage so the inspector cannot cover chart actions. */}
            <div
              className="studio-toolbar no-print"
              style={{
                position: "relative",
                flexShrink: 0,
                padding: "12px 14px",
                zIndex: 15,
                display: "flex",
                alignItems: "center",
                gap: 12,
                pointerEvents: "none",
                flexWrap: "wrap",
              }}
            >
              <div
                className="panel"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: 5,
                  pointerEvents: "auto",
                }}
              >
                <div
                  className="seg"
                  style={{ border: "none", background: "transparent", padding: 0 }}
                >
                  {VIEWS.map((v, i) => (
                    <HoverTip
                      key={v.id}
                      title={`${v.label} — press ${i + 1}`}
                      description={v.description}
                      side="top"
                    >
                      <button
                        className={"seg-item seg-item-col" + (view === v.id ? " active" : "")}
                        onClick={() => setView(v.id)}
                        aria-pressed={view === v.id}
                      >
                        <Icon name={v.icon} size={16} />
                        <span className="icon-nav-label">{v.label}</span>
                      </button>
                    </HoverTip>
                  ))}
                </div>
              </div>

              {view === "graph" && !!branches.length && (
                <div
                  className="panel"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    padding: 5,
                    pointerEvents: "auto",
                    maxWidth: "55vw",
                    overflowX: "auto",
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--color-muted)",
                      padding: "0 6px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Branch
                  </span>
                  {branches.map((s) => (
                    <button
                      key={s.side}
                      className={"seg-item" + (side === s.side ? " active" : "")}
                      onClick={() => setSide(s.side)}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {s.side} <span style={{ color: "var(--color-faint)" }}>{s.count}</span>
                    </button>
                  ))}
                </div>
              )}

              {(view === "tree" || view === "pedigree") && (
                <RootChip person={rootPerson} fallbackName={rootName} onPick={reRoot} />
              )}

              <div
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  gap: 8,
                  pointerEvents: "auto",
                  alignItems: "center",
                }}
              >
                {view !== "grid" && (
                  <>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setExportError(null);
                        exportStage(chartStage.current, exportName).catch((e: Error) =>
                          setExportError(e.message),
                        );
                      }}
                    >
                      PNG
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setExportError(null);
                        exportStage(chartStage.current, exportName, true).catch((e: Error) =>
                          setExportError(e.message),
                        );
                      }}
                    >
                      Print / PDF
                    </button>
                  </>
                )}
                {view !== "grid" && <ViewMenu showDepth={view === "tree" || view === "pedigree"} />}
                {busy && (
                  <div
                    className="panel"
                    style={{ padding: "7px 12px", fontSize: 12.5, color: "var(--color-muted)" }}
                  >
                    Laying out…
                  </div>
                )}
                {CANVAS_VIEWS.has(view) && (
                  <div
                    className="panel"
                    style={{ padding: "7px 12px", fontSize: 12.5, color: "var(--color-muted)" }}
                  >
                    {model.nodes.length} nodes
                  </div>
                )}
              </div>
            </div>

            {/* stage */}
            <div
              ref={chartStage}
              className={"studio-stage" + (selectedPid || creating ? " has-inspector" : "")}
              style={{ flex: 1, minHeight: 0, position: "relative" }}
            >
              {exportError && (
                <div
                  className="notice notice-error no-print"
                  role="alert"
                  style={{ position: "absolute", top: 90, left: 16, zIndex: 20 }}
                >
                  {exportError}
                </div>
              )}
              {view === "grid" && (
                <PeopleGrid
                  persons={
                    params.get("generation") != null && personIndex.size
                      ? (persons ?? []).filter(
                          (p) =>
                            personIndex.get(p.pid)?.generation === Number(params.get("generation")),
                        )
                      : (persons ?? [])
                  }
                  selectedPid={selectedPid}
                  onSelect={selectPid}
                  onFocus={focusTree}
                />
              )}

              {CANVAS_VIEWS.has(view) && (
                <FamilyCanvas
                  model={model}
                  dir={dir}
                  selectedId={selectedPid}
                  onSelect={selectPid}
                  onFocus={reRoot}
                  onRelate={relate}
                  focusSet={pathFocus}
                  exportName={exportName}
                  layoutMode={
                    (view === "tree" || view === "pedigree") && prefs.treeLayout === "enhanced"
                      ? "binary"
                      : "dagre"
                  }
                  ancestorMode={view === "pedigree"}
                />
              )}

              {view === "fan" && (
                <Suspense
                  fallback={
                    <div style={{ padding: 40, color: "var(--color-muted)" }}>
                      Loading fan chart…
                    </div>
                  }
                >
                  {pedQ.data ? (
                    <FanChart
                      root={pedQ.data}
                      colorBy={prefs.colorBy}
                      personIndex={personIndex}
                      onSelect={selectPid}
                      onFocus={focusPed}
                    />
                  ) : (
                    <EmptyState
                      icon="fan"
                      title="Pick someone to root the fan"
                      description="Search with ⌘K or open the pedigree view and double-click a person."
                    />
                  )}
                </Suspense>
              )}

              {view === "sunburst" && (
                <Suspense
                  fallback={
                    <div style={{ padding: 40, color: "var(--color-muted)" }}>
                      Loading sunburst…
                    </div>
                  }
                >
                  {treeQ.data ? (
                    <Sunburst
                      root={treeQ.data}
                      colorBy={prefs.colorBy}
                      personIndex={personIndex}
                      onSelect={selectPid}
                      onFocus={focusTree}
                    />
                  ) : (
                    <EmptyState
                      icon="sunburst"
                      title="Pick someone to root the sunburst"
                      description="Search with ⌘K or open the tree view and double-click a person."
                    />
                  )}
                </Suspense>
              )}

              {view === "clusters" && (
                <Suspense
                  fallback={
                    <div style={{ padding: 40, color: "var(--color-muted)" }}>
                      Loading family galaxy…
                    </div>
                  }
                >
                  {clustersQ.data?.length ? (
                    <ClusterGalaxy
                      clusters={clustersQ.data}
                      onSelectCluster={onSelectCluster}
                      personNames={personNames}
                    />
                  ) : (
                    <EmptyState
                      icon="clusters"
                      title="No families to show"
                      description="Import a workbook or add people to see the family galaxy."
                    />
                  )}
                </Suspense>
              )}

              {relQ.data && pathA && pathB && (
                <div
                  className="panel scale-in"
                  style={{
                    position: "absolute",
                    top: 90,
                    left: 14,
                    zIndex: 12,
                    padding: "10px 16px",
                    maxWidth: "min(360px, calc(100% - 28px))",
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--color-muted)",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span>
                      {personMap.get(pathB)?.name ?? pathB} is {personMap.get(pathA)?.name ?? pathA}
                      's
                    </span>
                    <button
                      className="icon-btn"
                      style={{ width: 20, height: 20, flexShrink: 0 }}
                      onClick={() => patchParams({ path: "" })}
                      title="Clear"
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                  {relQ.data.found ? (
                    <>
                      <div
                        style={{
                          fontSize: 20,
                          fontWeight: 800,
                          color: "var(--color-primary)",
                          marginTop: 2,
                          textTransform: "capitalize",
                        }}
                      >
                        {relQ.data.label}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--color-faint)", marginTop: 4 }}>
                        {pathPids.length} people on the path
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 13, color: "var(--color-muted)", marginTop: 4 }}>
                      No known relationship found.
                    </div>
                  )}
                </div>
              )}

              {(selectedPid || creating) && (
                <Inspector
                  pid={selectedPid}
                  creating={creating}
                  onClose={() => {
                    setSelectedPid(null);
                    setCreating(false);
                  }}
                  onSelectPid={selectPid}
                  onFocusTree={focusTree}
                  onFocusPedigree={focusPed}
                />
              )}
            </div>

            {/* hint bar + legend */}
            <div
              className="no-print"
              style={{
                position: "absolute",
                bottom: 12,
                left: 0,
                right: 0,
                display: "flex",
                justifyContent: "center",
                zIndex: 10,
                pointerEvents: "none",
              }}
            >
              <div
                className="panel"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "6px 14px",
                  fontSize: 12,
                  color: "var(--color-muted)",
                  pointerEvents: "auto",
                  flexWrap: "wrap",
                  justifyContent: "center",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                  {prefs.colorBy === "gender" &&
                    (
                      [
                        ["Male", "var(--color-male)"],
                        ["Female", "var(--color-female)"],
                        ["Unknown", "var(--color-unknown)"],
                      ] as const
                    ).map(([label, color]) => (
                      <span
                        key={label}
                        style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                      >
                        <span
                          style={{ width: 8, height: 8, borderRadius: "50%", background: color }}
                        />
                        {label}
                      </span>
                    ))}
                  {prefs.colorBy !== "gender" && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      Colored by{" "}
                      <strong style={{ color: "var(--color-text)", textTransform: "capitalize" }}>
                        {prefs.colorBy}
                      </strong>{" "}
                      — see legend
                    </span>
                  )}
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <span
                      style={{
                        width: 8,
                        height: 3,
                        borderRadius: 2,
                        background: "var(--color-good)",
                      }}
                    />
                    Living
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <span
                      style={{
                        width: 8,
                        height: 3,
                        borderRadius: 2,
                        background: "var(--color-bad)",
                      }}
                    />
                    Deceased
                  </span>
                </span>
                <span style={{ width: 1, height: 14, background: "var(--color-border)" }} />
                <span>{hint}</span>
                <span style={{ width: 1, height: 14, background: "var(--color-border)" }} />
                <span>
                  <span className="kbd">1–7</span> views · <span className="kbd">esc</span> close ·{" "}
                  <span className="kbd">?</span> help
                </span>
              </div>
            </div>
          </>
        )}
        {(stats?.total ?? 0) > 0 && <OnboardingHints />}
      </div>
    </ViewPrefsContext.Provider>
  );
}

/* ---------------------------------------------------------------- */

function StudioLanding({
  stats,
  clusters,
  onSelectCluster,
  onFocus,
  personNames,
}: {
  stats: Stats | undefined;
  clusters: ClusterSummary[] | undefined;
  onSelectCluster: (id: number) => void;
  onFocus: (pid: string) => void;
  personNames: Map<string, string>;
}) {
  const navigate = useNavigate();
  const recent = useMemo(() => getRecentFocus(), []);
  const largest = clusters?.[0];
  const deepest = useMemo(
    () =>
      clusters?.length
        ? clusters.reduce((a, b) => (b.maxGeneration > a.maxGeneration ? b : a))
        : undefined,
    [clusters],
  );

  if (stats && stats.total === 0) {
    return (
      <div style={{ position: "absolute", inset: 0 }}>
        <EmptyState
          icon="importExport"
          title="No family data yet"
          description="Import your Excel workbook to start exploring the tree, pedigree, and family galaxy."
          action={{ label: "Go to Import", onClick: () => navigate("/import-export") }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        padding: "20px 20px 0",
      }}
    >
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <div className="card" style={{ padding: "12px 18px", flex: 1, minWidth: 120 }}>
          <div style={{ fontSize: 24, fontWeight: 800 }}>{stats?.total ?? "—"}</div>
          <div style={{ fontSize: 11.5, color: "var(--color-muted)" }}>people</div>
        </div>
        <div className="card" style={{ padding: "12px 18px", flex: 1, minWidth: 120 }}>
          <div style={{ fontSize: 24, fontWeight: 800 }}>{clusters?.length ?? "—"}</div>
          <div style={{ fontSize: 11.5, color: "var(--color-muted)" }}>families</div>
        </div>
        <div className="card" style={{ padding: "12px 18px", flex: 1, minWidth: 120 }}>
          <div style={{ fontSize: 24, fontWeight: 800, color: "var(--color-accent)" }}>
            {stats ? stats.maxGenerationDepth + 1 : "—"}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--color-muted)" }}>generations</div>
        </div>
        <div className="card" style={{ padding: "12px 18px", flex: 1, minWidth: 120 }}>
          <div style={{ fontSize: 24, fontWeight: 800, color: "var(--color-good)" }}>
            {stats?.alive ?? "—"}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--color-muted)" }}>living</div>
        </div>
        {largest && (
          <div
            className="card"
            style={{ padding: "12px 18px", flex: 1.4, minWidth: 200, cursor: "pointer" }}
            onClick={() => onSelectCluster(largest.id)}
          >
            <div style={{ fontSize: 13, fontWeight: 700 }}>{largest.label}</div>
            <div style={{ fontSize: 11.5, color: "var(--color-muted)" }}>
              largest family · {largest.size} members
            </div>
          </div>
        )}
        {deepest && (
          <div
            className="card"
            style={{ padding: "12px 18px", flex: 1.4, minWidth: 200, cursor: "pointer" }}
            onClick={() => onSelectCluster(deepest.id)}
          >
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              {deepest.maxGeneration + 1} generations deep
            </div>
            <div style={{ fontSize: 11.5, color: "var(--color-muted)" }}>
              deepest lineage · {deepest.label}
            </div>
          </div>
        )}
      </div>

      {recent.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 12,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 11.5, color: "var(--color-faint)" }}>Recent:</span>
          {recent.map((r: RecentFocusEntry) => (
            <button
              key={r.pid}
              className="chip"
              style={{ cursor: "pointer" }}
              onClick={() => onFocus(r.pid)}
            >
              {r.name}
            </button>
          ))}
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
        <Suspense
          fallback={
            <div style={{ color: "var(--color-muted)", padding: 20 }}>Loading family galaxy…</div>
          }
        >
          {clusters && (
            <ClusterGalaxy
              clusters={clusters}
              onSelectCluster={onSelectCluster}
              personNames={personNames}
            />
          )}
        </Suspense>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 10,
          padding: "10px 0 16px",
          flexWrap: "wrap",
        }}
      >
        <button className="btn btn-primary" onClick={() => navigate(studioUrl({ view: "graph" }))}>
          Start exploring the graph →
        </button>
        <button className="btn" onClick={() => navigate("/dashboard")}>
          Family overview
        </button>
      </div>
    </div>
  );
}

function RootChip({
  person,
  fallbackName,
  onPick,
}: {
  person: Person | undefined;
  fallbackName: string;
  onPick: (pid: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = person?.name ?? fallbackName;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div
      ref={ref}
      className="panel"
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "5px 6px 5px 12px",
        pointerEvents: "auto",
      }}
    >
      <span style={{ fontSize: 12, color: "var(--color-muted)", whiteSpace: "nowrap" }}>
        Rooted at
      </span>
      <HoverTip
        title="Change root"
        description="Search anyone and re-root this chart on them"
        side="bottom"
      >
        <button
          className="btn"
          style={{ padding: "4px 9px 4px 6px", gap: 7 }}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          <span
            style={{
              width: 22,
              height: 22,
              borderRadius: "50%",
              background: genderColor(person?.gender ?? "U"),
              color: "#0b0e13",
              display: "grid",
              placeItems: "center",
              fontSize: 9.5,
              fontWeight: 700,
            }}
          >
            {initials(name)}
          </span>
          <span
            style={{
              fontWeight: 700,
              fontSize: 13,
              maxWidth: 200,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {name}
          </span>
          <ChevronDown
            size={14}
            strokeWidth={2}
            style={{
              color: "var(--color-muted)",
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform .15s",
            }}
          />
        </button>
      </HoverTip>
      {open && (
        <div
          className="panel scale-in"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            left: 0,
            width: 320,
            padding: 10,
            zIndex: 40,
          }}
        >
          <PersonPicker
            value={null}
            onChange={(pid) => {
              if (pid) {
                onPick(pid);
                setOpen(false);
              }
            }}
            placeholder="Search someone to re-root…"
          />
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */

type SortKey = "name" | "pid" | "whoseSide" | "dob" | "place" | "alive";

function PeopleGrid({
  persons,
  selectedPid,
  onSelect,
  onFocus,
}: {
  persons: Person[];
  selectedPid: string | null;
  onSelect: (pid: string) => void;
  onFocus: (pid: string) => void;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const ql = q.trim().toLowerCase();

  const rows = useMemo(() => {
    const base = ql
      ? persons.filter(
          (p) =>
            p.name.toLowerCase().includes(ql) ||
            p.pid.toLowerCase().includes(ql) ||
            (p.place ?? "").toLowerCase().includes(ql) ||
            (p.whoseSide ?? "").toLowerCase().includes(ql),
        )
      : persons;
    const val = (p: Person): string => {
      if (sort.key === "alive") return p.alive === null ? "" : p.alive ? "living" : "deceased";
      const v = p[sort.key];
      return v == null ? "" : String(v);
    };
    return [...base].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      if (va === "" && vb === "") return 0;
      if (va === "") return 1; // empties last, whatever the direction
      if (vb === "") return -1;
      return va.localeCompare(vb, undefined, { numeric: true, sensitivity: "base" }) * sort.dir;
    });
  }, [persons, ql, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  const th: React.CSSProperties = {
    textAlign: "left",
    padding: "10px 14px",
    fontSize: 11,
    color: "var(--color-muted)",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    fontWeight: 700,
    position: "sticky",
    top: 0,
    background: "var(--color-surface)",
    borderBottom: "1px solid var(--color-border)",
    cursor: "pointer",
    userSelect: "none",
    whiteSpace: "nowrap",
  };
  const td: React.CSSProperties = {
    padding: "9px 14px",
    fontSize: 13.5,
    borderBottom: "1px solid var(--color-border)",
  };

  const Th = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <th
      style={th}
      onClick={() => toggleSort(k)}
      aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
      title="Sort"
    >
      {children}
      <span
        style={{
          marginLeft: 5,
          color: sort.key === k ? "var(--color-primary)" : "var(--color-faint)",
          fontSize: 9,
        }}
      >
        {sort.key === k ? (sort.dir === 1 ? "▲" : "▼") : "△"}
      </span>
    </th>
  );

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: "76px 14px 56px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        className="card"
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: 12,
            borderBottom: "1px solid var(--color-border)",
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <input
            className="input"
            style={{ maxWidth: 360 }}
            placeholder="Filter people…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <span style={{ fontSize: 13, color: "var(--color-muted)" }}>
            {rows.length} of {persons.length}
          </span>
        </div>
        <div style={{ overflowY: "auto", flex: 1 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <Th k="name">Name</Th>
                <Th k="pid">ID</Th>
                <Th k="whoseSide">Branch</Th>
                <Th k="dob">Born</Th>
                <Th k="place">Place</Th>
                <Th k="alive">Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr
                  key={p.pid}
                  onClick={() => onSelect(p.pid)}
                  onDoubleClick={() => onFocus(p.pid)}
                  style={{
                    cursor: "pointer",
                    background: p.pid === selectedPid ? "var(--color-surface-2)" : "transparent",
                  }}
                  onMouseEnter={(e) => {
                    if (p.pid !== selectedPid)
                      e.currentTarget.style.background = "var(--color-bg-2)";
                  }}
                  onMouseLeave={(e) => {
                    if (p.pid !== selectedPid) e.currentTarget.style.background = "transparent";
                  }}
                >
                  <td style={td}>
                    <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: "50%",
                          background: genderColor(p.gender),
                          color: "#0b0e13",
                          display: "grid",
                          placeItems: "center",
                          fontSize: 10.5,
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {initials(p.name)}
                      </span>
                      <span style={{ fontWeight: 600 }}>{p.name}</span>
                    </span>
                  </td>
                  <td
                    style={{
                      ...td,
                      color: "var(--color-muted)",
                      fontFamily: "ui-monospace, monospace",
                      fontSize: 12.5,
                    }}
                  >
                    {p.pid}
                  </td>
                  <td style={td}>{p.whoseSide ?? "—"}</td>
                  <td style={td}>{p.dob ?? "—"}</td>
                  <td style={td}>{p.place ?? "—"}</td>
                  <td style={td}>
                    <span
                      className="badge"
                      style={{
                        color: p.alive ? "var(--color-good)" : "var(--color-muted)",
                        background: "var(--color-surface-2)",
                      }}
                    >
                      {p.alive === null ? "Unknown" : p.alive ? "Living" : "Deceased"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
