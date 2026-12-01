import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ContactRound } from "lucide-react";
import type { Person } from "@ft/shared";
import { boundedNeighborhood } from "../canvas/neighborhood.ts";
import { buildFamilyTree } from "../canvas/familyTree.ts";
import { exportVector, exportStage } from "../lib/chartExport.ts";
import { QueryError } from "../components/QueryState.tsx";
import { api } from "../lib/api.ts";
import { genderColor, initials } from "../lib/format.ts";
import { useViewPrefs, type ColorBy } from "../lib/viewPrefs.ts";
import { useShortcut } from "../lib/shortcuts.ts";
import {
  personUrl,
  readStudioView,
  readTreePreset,
  relateUrl,
  type StudioView,
} from "../lib/links.ts";
import { TREE_PRESET_IDS, TREE_PRESETS, type TreePreset } from "../lib/treePresets.ts";
import { pushRecentFocus } from "../lib/recentFocus.ts";
import { FamilyCanvas } from "../canvas/FamilyCanvas.tsx";
import {
  fromGraph,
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
type View = StudioView;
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
    description: "Explore ancestors, descendants, cousins, and both sides of a marriage",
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
];
const CANVAS_VIEWS = new Set<View>(["graph", "tree", "pedigree"]);
const COLOR_CYCLE: ColorBy[] = ["gender", "family", "generation", "side", "living"];

export function StudioHub() {
  const navigate = useNavigate();
  const { prefs, setPrefs, setTreePrefs } = useViewPrefs();
  const [params, setParams] = useSearchParams();
  const [selectedPid, setSelectedPid] = useState<string | null>(null);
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
  const view = readStudioView(params);
  const treePreset = readTreePreset(params);
  const treePrefs = prefs.treeViews[treePreset];
  const side = params.get("side") ?? "";
  const clusterParam = params.get("cluster") ?? "";
  const focusParam = params.get("focus") ?? "";
  const focusPid = focusParam || persons?.[0]?.pid || "";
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

  const setView = useCallback(
    (v: View) => patchParams({ view: v, tree: treePreset === "branches" ? "" : treePreset }),
    [patchParams, treePreset],
  );
  const setSide = useCallback(
    (s: string) => patchParams({ view: "graph", side: s, cluster: "", branch: "" }, true),
    [patchParams],
  );

  const processedFocus = useRef<string | null>(null);
  const focusTree = useCallback(
    (pid: string) => {
      processedFocus.current = pid;

      setSelectedPid(pid);
      patchParams({ view: "tree", focus: pid, tree: treePreset === "branches" ? "" : treePreset });
    },
    [patchParams, treePreset],
  );
  const focusPed = useCallback(
    (pid: string) => {
      processedFocus.current = pid;

      setSelectedPid(pid);
      patchParams({ view: "pedigree", focus: pid });
    },
    [patchParams],
  );
  const focusGraph = useCallback(
    (pid: string) => {
      processedFocus.current = pid;

      setSelectedPid(pid);
      patchParams({ view: "graph", focus: pid });
    },
    [patchParams],
  );
  const selectPid = useCallback((pid: string | null) => {
    setSelectedPid(pid);
  }, []);

  // A linked chart opens as an overview. Inspection follows a separate action.
  useEffect(() => {
    if (!personMap.size) return;
    if (processedFocus.current === focusParam) return;
    processedFocus.current = focusParam;
    setSelectedPid(null);
    const p = personMap.get(focusParam);
    if (p) pushRecentFocus(focusParam, p.name);
  }, [focusParam, personMap]);

  // relatives of the current selection — powers arrow-key navigation below
  const { data: selRelatives } = useQuery({
    queryKey: ["relatives", selectedPid],
    queryFn: () => api.relatives(selectedPid!),
    enabled: !!selectedPid,
  });

  // Deep-link color mode: /?color=family (and keep prefs in sync when the URL changes).
  useEffect(() => {
    if (colorParam && COLOR_CYCLE.includes(colorParam)) {
      setPrefs({ colorBy: colorParam });
    }
  }, [colorParam, setPrefs]);

  useShortcut(
    "Studio",
    "escape",
    "Close inspector",
    () => {
      setSelectedPid(null);
    },
    [],
  );
  useShortcut("Studio", "1", "Graph view", () => setView("graph"), [setView]);
  useShortcut("Studio", "2", "Tree view", () => setView("tree"), [setView]);
  useShortcut("Studio", "3", "Pedigree view", () => setView("pedigree"), [setView]);
  useShortcut("Studio", "4", "Grid view", () => setView("grid"), [setView]);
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
  const changeDepth = useCallback(
    (delta: number) => {
      if (view === "tree") {
        const field = treePreset === "ancestors" ? "ancestorDepth" : "descendantDepth";
        setTreePrefs(treePreset, { [field]: Math.min(8, Math.max(0, treePrefs[field] + delta)) });
      } else {
        setPrefs({ treeDepth: Math.min(8, Math.max(2, prefs.treeDepth + delta)) });
      }
    },
    [view, treePreset, treePrefs, prefs.treeDepth, setPrefs, setTreePrefs],
  );
  useShortcut("Studio", "[", "Decrease tree depth", () => changeDepth(-1), [changeDepth]);
  useShortcut("Studio", "]", "Increase tree depth", () => changeDepth(1), [changeDepth]);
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

  // Tree needs recorded links from the whole archive, including other branches.
  const graphSide = view === "graph" ? side : "";
  const graphCluster = view === "graph" ? clusterParam : "";
  const graphQ = useQuery({
    queryKey: ["graph", graphSide, graphCluster],
    queryFn: () =>
      api.graph({
        side: graphSide || undefined,
        cluster: graphCluster ? Number(graphCluster) : undefined,
      }),
    enabled: (view === "graph" && !!stats?.total) || (view === "tree" && !!focusPid),
  });
  const pedQ = useQuery({
    queryKey: ["ancestors", focusPid, prefs.treeDepth],
    queryFn: () => api.ancestors(focusPid, prefs.treeDepth),
    enabled: view === "pedigree" && personMap.has(focusPid),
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
  const fullModel = useMemo<FlowModel>(() => {
    let m: FlowModel;
    if (view === "graph" || view === "tree") {
      m = graphQ.data ? fromGraph(graphQ.data) : EMPTY;
      if (view === "tree") m = buildFamilyTree(m, focusPid, treePrefs);
    } else if (view === "pedigree") m = pedQ.data ? fromAncestors(pedQ.data) : EMPTY;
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
    pedQ.data,
    personMap,
    personIndex,
    focusPid,
    treePrefs,
    pathPids,
    pathA,
    pathB,
  ]);

  const requested = Number(params.get("limit"));
  const limit = Number.isSafeInteger(requested) && requested > 0 ? Math.max(120, requested) : 120;
  const model = useMemo(() => {
    if (view === "tree") return boundedNeighborhood(fullModel, [focusPid, ...pathPids], limit);
    if (view === "graph") return boundedNeighborhood(fullModel, [...pathPids, focusParam], limit);
    return fullModel;
  }, [fullModel, pathPids, focusPid, focusParam, limit, view]);
  const partners = useMemo(() => {
    const ids = new Set<string>();
    for (const edge of fullModel.edges) {
      if (edge.kind !== "spouse") continue;
      ids.add(edge.source);
      ids.add(edge.target);
    }
    return ids;
  }, [fullModel.edges]);
  const selectChartPerson = (pid: string | null) => {
    if (view === "tree" && pid && pid !== focusPid && partners.has(pid)) {
      processedFocus.current = pid;
      const person = personMap.get(pid);
      if (person) pushRecentFocus(pid, person.name);
      setSelectedPid(null);
      patchParams({ focus: pid, path: "" });
    } else selectPid(pid);
  };
  const omitted = fullModel.nodes.length - model.nodes.length;
  const asList = params.get("display") === "list" && CANVAS_VIEWS.has(view);
  const pathFocus = useMemo(
    () => (pathPids.length ? pathFocusSet(model, pathPids) : null),
    [model, pathPids],
  );

  const dir = view === "tree" ? treePrefs.direction : view === "pedigree" ? "LR" : "TB";
  const activeQuery = {
    graph: graphQ,
    tree: graphQ,
    pedigree: pedQ,
    grid: peopleQuery,
  }[view];
  const busy = activeQuery.isFetching;
  const rootPerson = personMap.get(focusPid);
  const rootName = rootPerson?.name ?? focusPid;
  const reRoot = view === "pedigree" ? focusPed : focusTree;
  const exportName = (
    view === "graph"
      ? `graph-${side || "all"}`
      : `${view === "tree" ? treePreset : view}-${rootName}`
  )
    .replace(/[^\w-]+/g, "_")
    .toLowerCase();

  const hint =
    view === "grid"
      ? "Click a row to inspect · double-click for family tree · click headers to sort"
      : view === "tree"
        ? "Click a spouse to see both sides of their family · double-click any person to re-center"
        : view === "pedigree"
          ? "Click a node to inspect · double-click to re-root the pedigree · shift-click a second node to relate them"
          : "Click a node to inspect · double-click to grow a tree from it · shift-click a second node to relate them";

  const loadError = statsQuery.error || peopleQuery.error || activeQuery.error;
  if (loadError)
    return (
      <QueryError
        error={loadError}
        retry={() => {
          statsQuery.refetch();
          peopleQuery.refetch();
          if (view !== "grid") activeQuery.refetch();
        }}
      />
    );
  return (
    <div className="studio-workspace">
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
          <div className="seg" style={{ border: "none", background: "transparent", padding: 0 }}>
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

        <label className="compact-view-picker">
          <span>View</span>
          <select className="input" value={view} onChange={(e) => setView(e.target.value as View)}>
            {VIEWS.map((v) => (
              <option value={v.id} key={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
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
            <select
              className="studio-branch-select"
              aria-label="Graph branch"
              value={side}
              onChange={(e) => setSide(e.target.value)}
            >
              <option value="">All branches</option>
              {branches.map((s) => (
                <option key={s.side} value={s.side}>
                  {s.side} ({s.count})
                </option>
              ))}
            </select>
          </div>
        )}

        {view === "tree" && (
          <label className="tree-preset-picker panel">
            <span>Tree layout</span>
            <select
              className="studio-branch-select"
              value={treePreset}
              title={TREE_PRESETS[treePreset].description}
              onChange={(e) => {
                const preset = e.target.value as TreePreset;
                patchParams({ view: "tree", tree: preset === "branches" ? "" : preset });
              }}
            >
              {TREE_PRESET_IDS.map((id) => (
                <option value={id} key={id}>
                  {TREE_PRESETS[id].label}
                </option>
              ))}
            </select>
          </label>
        )}
        {(view === "tree" || view === "pedigree") && !!persons?.length && (
          <RootChip
            person={rootPerson}
            fallbackName={rootName}
            onPick={(pid) => patchParams({ focus: pid })}
          />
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
          {CANVAS_VIEWS.has(view) && model.nodes.length > 0 && (
            <button
              className="btn btn-sm"
              aria-pressed={asList}
              onClick={() => patchParams({ display: asList ? "" : "list" })}
            >
              {asList ? "Chart" : "List"}
            </button>
          )}
          {CANVAS_VIEWS.has(view) && !asList && model.nodes.length > 0 && (
            <details
              className="vector-actions"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  e.currentTarget.open = false;
                  e.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary className="btn btn-sm">Export</summary>
              <div
                className="vector-menu"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button")) {
                    const menu = e.currentTarget.closest("details");
                    if (menu) {
                      menu.open = false;
                      menu.querySelector("summary")?.focus();
                    }
                  }
                }}
              >
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    setExportError(null);
                    exportStage(chartStage.current, exportName).catch((e: Error) =>
                      setExportError(e.message),
                    );
                  }}
                >
                  Download PNG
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
                {[false, true].map((tile) => (
                  <button
                    className="btn"
                    key={String(tile)}
                    onClick={() => {
                      setExportError(null);
                      exportVector(chartStage.current, exportName, tile).catch((error: Error) =>
                        setExportError(error.message),
                      );
                    }}
                  >
                    {tile ? "Print tiled chart" : "Download SVG"}
                  </button>
                ))}
              </div>
            </details>
          )}
          {view !== "grid" && (
            <ViewMenu
              key={view}
              treePreset={view === "tree" ? treePreset : undefined}
              showDepth={view === "pedigree"}
            />
          )}
          {CANVAS_VIEWS.has(view) && rootPerson && (view !== "graph" || focusParam) && (
            <button
              className="btn btn-sm studio-inspect-action"
              aria-label={`Inspect ${rootPerson.name}`}
              aria-pressed={selectedPid === focusPid}
              onClick={() => selectPid(selectedPid === focusPid ? null : focusPid)}
            >
              <ContactRound size={15} aria-hidden="true" /> Inspect
            </button>
          )}
          {CANVAS_VIEWS.has(view) && (model.nodes.length > 0 || busy) && (
            <div className="studio-chart-count">
              <span role="status">
                {busy && !model.nodes.length
                  ? "Loading chart…"
                  : `${model.nodes.length} ${model.nodes.length === 1 ? "person" : "people"}`}
              </span>
              {omitted > 0 && (
                <button
                  className="expand-neighborhood"
                  onClick={() =>
                    patchParams({ limit: String(Math.min(fullModel.nodes.length, limit * 2)) })
                  }
                >
                  Show more ({omitted} hidden)
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* stage */}
      <div
        ref={chartStage}
        className={"studio-stage" + (selectedPid ? " has-inspector" : "")}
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
                    (p) => personIndex.get(p.pid)?.generation === Number(params.get("generation")),
                  )
                : (persons ?? [])
            }
            selectedPid={selectedPid}
            onSelect={selectPid}
            onFocus={focusTree}
          />
        )}

        {CANVAS_VIEWS.has(view) && !busy && !!stats && !!persons && !model.nodes.length && (
          <div className="studio-empty card">
            <h1>{stats.total ? "No people in this chart" : "Start your family tree"}</h1>
            <p className="muted">
              {stats.total
                ? "Choose a different person or clear the branch filter."
                : "Add a person to start connecting your family."}
            </p>
            <button
              className="btn btn-primary"
              onClick={() =>
                stats.total
                  ? patchParams({ focus: "", side: "", cluster: "", path: "" })
                  : patchParams({ new: "1" })
              }
            >
              {stats.total ? "Reset chart selection" : "Add the first person"}
            </button>
          </div>
        )}
        {asList && model.nodes.length > 0 && (
          <div className="chart-record-list">
            <h2>People in this chart</h2>
            <ul>
              {model.nodes.map((n) => (
                <li key={n.id}>
                  <button onClick={() => selectChartPerson(n.id)}>{n.name}</button>
                  <span>
                    {[n.id, n.dob, n.sub !== n.id ? n.sub : null].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {CANVAS_VIEWS.has(view) && !asList && model.nodes.length > 0 && (
          <FamilyCanvas
            model={model}
            dir={dir}
            selectedId={selectedPid}
            onSelect={selectChartPerson}
            onFocus={reRoot}
            onRelate={relate}
            focusSet={pathFocus}
            exportName={exportName}
            layoutMode={view === "pedigree" && prefs.treeLayout === "enhanced" ? "binary" : "dagre"}
            ancestorMode={view === "pedigree"}
            treeLayout={
              view === "tree"
                ? {
                    branchSpacing: treePrefs.branchSpacing,
                    reverse: treePreset === "ancestors",
                  }
                : undefined
            }
          />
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

        {selectedPid && (
          <Inspector
            pid={selectedPid}
            creating={false}
            onClose={() => {
              setSelectedPid(null);
            }}
            onSelectPid={selectPid}
            onFocusTree={focusTree}
            onFocusPedigree={focusPed}
          />
        )}
      </div>

      {/* hint bar + legend */}
      <div
        className="studio-hints no-print"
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
                <span key={label} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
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
    </div>
  );
}

/* ---------------------------------------------------------------- */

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
      className="panel root-chip"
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
          className="panel scale-in root-picker"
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
