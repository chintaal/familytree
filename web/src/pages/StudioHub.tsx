import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { Person } from "@ft/shared";
import { api } from "../lib/api.ts";
import { genderColor, initials } from "../lib/format.ts";
import { useViewPrefsState, ViewPrefsContext } from "../lib/viewPrefs.ts";
import { FamilyCanvas } from "../canvas/FamilyCanvas.tsx";
import { fromGraph, fromTree, fromAncestors, type FlowModel } from "../canvas/model.ts";
import { Inspector } from "../components/Inspector.tsx";
import { Icon, type AppIconName } from "../components/icons.tsx";
import { HoverTip } from "../components/HoverTip.tsx";
import { ViewMenu } from "../components/ViewMenu.tsx";

type View = "graph" | "tree" | "pedigree" | "grid";
const EMPTY: FlowModel = { nodes: [], edges: [] };
const VIEWS: { id: View; label: string; icon: AppIconName; description: string }[] = [
  { id: "graph", label: "Graph", icon: "graph", description: "Explore family connections across branches" },
  { id: "tree", label: "Tree", icon: "tree", description: "Descendant tree rooted at a chosen person" },
  { id: "pedigree", label: "Pedigree", icon: "pedigree", description: "Ancestor chart showing parents and grandparents" },
  { id: "grid", label: "Grid", icon: "grid", description: "Searchable table of all family members" },
];

export function StudioHub() {
  const viewPrefsState = useViewPrefsState();
  const { prefs } = viewPrefsState;
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>("graph");
  const [side, setSide] = useState("");
  const [focusPid, setFocusPid] = useState("");
  const [selectedPid, setSelectedPid] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const { data: stats } = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const { data: persons } = useQuery({ queryKey: ["persons-all"], queryFn: () => api.persons() });
  const personMap = useMemo(() => new Map((persons ?? []).map((p) => [p.pid, p])), [persons]);
  // "(none)" is a synthetic label for unsided people; the graph endpoint can't isolate it.
  const branches = useMemo(() => (stats?.bySide ?? []).filter((s) => s.side && s.side !== "(none)"), [stats]);

  // defaults once data arrives
  useEffect(() => { if (!side && branches.length) setSide(branches[0].side); }, [branches, side]);
  useEffect(() => { if (!focusPid && persons?.length) setFocusPid(persons[0].pid); }, [persons, focusPid]);

  // apply deep-link params from the shell / command palette, then clear them
  useEffect(() => {
    const v = params.get("view") as View | null;
    const f = params.get("focus");
    const n = params.get("new");
    let touched = false;
    if (v && VIEWS.some((x) => x.id === v)) { setView(v); touched = true; }
    if (f) { setFocusPid(f); setSelectedPid(f); setCreating(false); const p = personMap.get(f); if (p?.whoseSide) setSide(p.whoseSide); touched = true; }
    if (n === "1") { setCreating(true); setSelectedPid(null); touched = true; }
    if (touched) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const graphQ = useQuery({ queryKey: ["graph", side], queryFn: () => api.graph(side || undefined), enabled: view === "graph" && !!side });
  const treeQ = useQuery({ queryKey: ["tree", focusPid, prefs.treeDepth], queryFn: () => api.tree(focusPid, prefs.treeDepth), enabled: view === "tree" && !!focusPid });
  const pedQ = useQuery({ queryKey: ["ancestors", focusPid, prefs.treeDepth], queryFn: () => api.ancestors(focusPid, prefs.treeDepth), enabled: view === "pedigree" && !!focusPid });

  const model = useMemo<FlowModel>(() => {
    let m: FlowModel;
    if (view === "graph") m = graphQ.data ? fromGraph(graphQ.data) : EMPTY;
    else if (view === "tree") m = treeQ.data ? fromTree(treeQ.data) : EMPTY;
    else if (view === "pedigree") m = pedQ.data ? fromAncestors(pedQ.data) : EMPTY;
    else return EMPTY;

    if (!personMap.size) return m;
    return {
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
  }, [view, graphQ.data, treeQ.data, pedQ.data, personMap]);

  const dir = view === "pedigree" ? "LR" : "TB";
  const busy = (view === "graph" && graphQ.isFetching) || (view === "tree" && treeQ.isFetching) || (view === "pedigree" && pedQ.isFetching);
  const rootName = personMap.get(focusPid)?.name ?? focusPid;

  const focusTree = (pid: string) => { setView("tree"); setFocusPid(pid); setSelectedPid(pid); };
  const focusPed = (pid: string) => { setView("pedigree"); setFocusPid(pid); setSelectedPid(pid); };
  const selectPid = (pid: string | null) => { setCreating(false); setSelectedPid(pid); };

  return (
    <ViewPrefsContext.Provider value={viewPrefsState}>
    <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      {/* floating toolbar */}
      <div style={{ position: "absolute", top: 14, left: 14, right: 14, zIndex: 15, display: "flex", alignItems: "center", gap: 12, pointerEvents: "none", flexWrap: "wrap" }}>
        <div className="panel" style={{ display: "flex", alignItems: "center", gap: 6, padding: 5, pointerEvents: "auto" }}>
          <div className="seg" style={{ border: "none", background: "transparent", padding: 0 }}>
            {VIEWS.map((v) => (
              <HoverTip key={v.id} title={v.label} description={v.description} side="top">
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
          <div className="panel" style={{ display: "flex", alignItems: "center", gap: 4, padding: 5, pointerEvents: "auto", maxWidth: "55vw", overflowX: "auto" }}>
            <span style={{ fontSize: 12, color: "var(--color-muted)", padding: "0 6px", whiteSpace: "nowrap" }}>Branch</span>
            {branches.map((s) => (
              <button key={s.side} className={"seg-item" + (side === s.side ? " active" : "")} onClick={() => setSide(s.side)} style={{ whiteSpace: "nowrap" }}>
                {s.side} <span style={{ color: "var(--color-faint)" }}>{s.count}</span>
              </button>
            ))}
          </div>
        )}

        {(view === "tree" || view === "pedigree") && (
          <div className="panel" style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", pointerEvents: "auto" }}>
            <span style={{ fontSize: 12, color: "var(--color-muted)" }}>Rooted at</span>
            <span style={{ width: 22, height: 22, borderRadius: "50%", background: genderColor(personMap.get(focusPid)?.gender ?? "U"), color: "#0b0e13", display: "grid", placeItems: "center", fontSize: 9.5, fontWeight: 700 }}>{initials(rootName)}</span>
            <span style={{ fontWeight: 700, fontSize: 13 }}>{rootName}</span>
          </div>
        )}

        <div style={{ marginLeft: "auto", display: "flex", gap: 8, pointerEvents: "auto", alignItems: "center" }}>
          {view !== "grid" && <ViewMenu showDepth={view === "tree" || view === "pedigree"} />}
          {busy && <div className="panel" style={{ padding: "7px 12px", fontSize: 12.5, color: "var(--color-muted)" }}>Laying out…</div>}
          {view !== "grid" && <div className="panel" style={{ padding: "7px 12px", fontSize: 12.5, color: "var(--color-muted)" }}>{model.nodes.length} nodes</div>}
        </div>
      </div>

      {/* stage */}
      <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
        {view === "grid"
          ? <PeopleGrid persons={persons ?? []} selectedPid={selectedPid} onSelect={selectPid} onFocus={focusTree} />
          : <FamilyCanvas model={model} dir={dir} selectedId={selectedPid} onSelect={selectPid} onFocus={focusTree} />}

        {(selectedPid || creating) && (
          <Inspector
            pid={selectedPid}
            creating={creating}
            onClose={() => { setSelectedPid(null); setCreating(false); }}
            onSelectPid={selectPid}
            onFocusTree={focusTree}
            onFocusPedigree={focusPed}
          />
        )}
      </div>

      {/* hint bar */}
      <div style={{ position: "absolute", bottom: 12, left: 0, right: 0, display: "flex", justifyContent: "center", zIndex: 10, pointerEvents: "none" }}>
        <div className="panel" style={{ padding: "6px 14px", fontSize: 12, color: "var(--color-muted)", pointerEvents: "auto" }}>
          {view === "grid" ? "Click a row to inspect · double-click for descendant tree" : "Click a node to inspect · double-click to grow a tree from it · drag to rearrange"}
        </div>
      </div>
    </div>
    </ViewPrefsContext.Provider>
  );
}

/* ---------------------------------------------------------------- */

function PeopleGrid({ persons, selectedPid, onSelect, onFocus }: {
  persons: Person[]; selectedPid: string | null; onSelect: (pid: string) => void; onFocus: (pid: string) => void;
}) {
  const [q, setQ] = useState("");
  const ql = q.trim().toLowerCase();
  const rows = ql
    ? persons.filter((p) => p.name.toLowerCase().includes(ql) || p.pid.toLowerCase().includes(ql) || (p.place ?? "").toLowerCase().includes(ql) || (p.whoseSide ?? "").toLowerCase().includes(ql))
    : persons;

  const th: React.CSSProperties = { textAlign: "left", padding: "10px 14px", fontSize: 11, color: "var(--color-muted)", textTransform: "uppercase", letterSpacing: 0.6, fontWeight: 700, position: "sticky", top: 0, background: "var(--color-surface)", borderBottom: "1px solid var(--color-border)" };
  const td: React.CSSProperties = { padding: "9px 14px", fontSize: 13.5, borderBottom: "1px solid var(--color-border)" };

  return (
    <div style={{ position: "absolute", inset: 0, padding: "76px 14px 56px", display: "flex", flexDirection: "column" }}>
      <div className="card" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: 12, borderBottom: "1px solid var(--color-border)", display: "flex", alignItems: "center", gap: 12 }}>
          <input className="input" style={{ maxWidth: 360 }} placeholder="Filter people…" value={q} onChange={(e) => setQ(e.target.value)} />
          <span style={{ fontSize: 13, color: "var(--color-muted)" }}>{rows.length} of {persons.length}</span>
        </div>
        <div style={{ overflowY: "auto", flex: 1 }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr><th style={th}>Name</th><th style={th}>ID</th><th style={th}>Branch</th><th style={th}>Born</th><th style={th}>Place</th><th style={th}>Status</th></tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr
                  key={p.pid}
                  onClick={() => onSelect(p.pid)}
                  onDoubleClick={() => onFocus(p.pid)}
                  style={{ cursor: "pointer", background: p.pid === selectedPid ? "var(--color-surface-2)" : "transparent" }}
                  onMouseEnter={(e) => { if (p.pid !== selectedPid) e.currentTarget.style.background = "var(--color-bg-2)"; }}
                  onMouseLeave={(e) => { if (p.pid !== selectedPid) e.currentTarget.style.background = "transparent"; }}
                >
                  <td style={td}>
                    <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <span style={{ width: 26, height: 26, borderRadius: "50%", background: genderColor(p.gender), color: "#0b0e13", display: "grid", placeItems: "center", fontSize: 10.5, fontWeight: 700, flexShrink: 0 }}>{initials(p.name)}</span>
                      <span style={{ fontWeight: 600 }}>{p.name}</span>
                    </span>
                  </td>
                  <td style={{ ...td, color: "var(--color-muted)", fontFamily: "ui-monospace, monospace", fontSize: 12.5 }}>{p.pid}</td>
                  <td style={td}>{p.whoseSide ?? "—"}</td>
                  <td style={td}>{p.dob ?? "—"}</td>
                  <td style={td}>{p.place ?? "—"}</td>
                  <td style={td}>
                    <span className="badge" style={{ color: p.alive ? "var(--color-good)" : "var(--color-muted)", background: "var(--color-surface-2)" }}>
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
