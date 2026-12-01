import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { genderColor, initials } from "../lib/format.ts";
import { Icon, type AppIconName } from "./icons.tsx";
import { studioUrl } from "../lib/links.ts";

interface Cmd {
  id: string;
  label: string;
  hint?: string;
  icon: AppIconName;
  group: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onToggleTheme,
}: {
  open: boolean;
  onClose: () => void;
  onToggleTheme: () => void;
}) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 150);
    return () => clearTimeout(t);
  }, [q]);

  const { data: people } = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.persons(debounced),
    enabled: open && debounced.trim().length > 0,
  });

  const go = useCallback(
    (to: string) => {
      navigate(to);
      onClose();
    },
    [navigate, onClose],
  );

  const commands: Cmd[] = useMemo(
    () => [
      {
        id: "studio",
        label: "Open Studio canvas",
        icon: "studio",
        group: "Navigate",
        run: () => go(studioUrl({ view: "graph" })),
      },
      {
        id: "dashboard",
        label: "Family overview",
        icon: "dashboard",
        group: "Navigate",
        run: () => go("/dashboard"),
      },
      {
        id: "v-graph",
        label: "Switch to Graph view",
        hint: "1",
        icon: "graph",
        group: "Views",
        run: () => go(studioUrl({ view: "graph" })),
      },
      {
        id: "v-tree",
        label: "Switch to Family Branches",
        hint: "2",
        icon: "tree",
        group: "Views",
        run: () => go(studioUrl({ view: "tree" })),
      },
      {
        id: "v-ped",
        label: "Switch to Pedigree",
        hint: "3",
        icon: "pedigree",
        group: "Views",
        run: () => go(studioUrl({ view: "pedigree" })),
      },
      {
        id: "v-grid",
        label: "Switch to Data Grid",
        hint: "4",
        icon: "grid",
        group: "Views",
        run: () => go(studioUrl({ view: "grid" })),
      },
      {
        id: "v-hourglass",
        label: "Switch to Hourglass Tree",
        icon: "tree",
        group: "Views",
        run: () => go(studioUrl({ view: "tree", treePreset: "hourglass" })),
      },
      {
        id: "v-descendants",
        label: "Switch to Descendants Tree",
        icon: "tree",
        group: "Views",
        run: () => go(studioUrl({ view: "tree", treePreset: "descendants" })),
      },
      {
        id: "v-ancestors",
        label: "Switch to Ancestors Tree",
        icon: "pedigree",
        group: "Views",
        run: () => go(studioUrl({ view: "tree", treePreset: "ancestors" })),
      },
      {
        id: "add",
        label: "Add a new person",
        hint: "Create",
        icon: "add",
        group: "Actions",
        run: () => go("/?new=1"),
      },
      {
        id: "theme",
        label: "Toggle light / dark theme",
        icon: "themeToggle",
        group: "Actions",
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: "people",
        label: "All people",
        icon: "people",
        group: "Navigate",
        run: () => go("/data"),
      },
      {
        id: "relate",
        label: "How are two people related?",
        icon: "relate",
        group: "Navigate",
        run: () => go("/path"),
      },
      {
        id: "quality",
        label: "Data quality report",
        icon: "quality",
        group: "Navigate",
        run: () => go("/quality"),
      },
      {
        id: "io",
        label: "Import / Export",
        icon: "importExport",
        group: "Navigate",
        run: () => go("/import-export"),
      },
    ],
    [go, onToggleTheme, onClose],
  );

  const items = useMemo(() => {
    const ql = q.trim().toLowerCase();
    const filteredCmds = ql
      ? commands.filter(
          (c) => c.label.toLowerCase().includes(ql) || c.group.toLowerCase().includes(ql),
        )
      : commands;
    const personItems: Cmd[] = (people ?? []).slice(0, 7).map((p) => ({
      id: `p-${p.pid}`,
      label: p.name,
      hint: p.pid + (p.place ? ` · ${p.place}` : ""),
      icon: "people",
      group: "People",
      run: () => go(studioUrl({ focus: p.pid })),
    }));

    return [...personItems, ...filteredCmds];
  }, [q, commands, people, go]);
  useEffect(() => {
    setActive(0);
  }, [debounced, q]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive((a) => Math.min(a + 1, items.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive((a) => Math.max(a - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        items[active]?.run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items, active, onClose]);

  if (!open) return null;

  let lastGroup = "";

  return (
    <div
      className="overlay-in"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        background: "rgba(4,6,10,0.55)",
        display: "flex",
        justifyContent: "center",
        paddingTop: "12vh",
      }}
      onMouseDown={onClose}
    >
      <div
        className="panel scale-in"
        style={{
          width: "min(620px, 92vw)",
          height: "fit-content",
          maxHeight: "70vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 16px",
            borderBottom: "1px solid var(--color-border)",
          }}
        >
          <Icon name="search" size={17} style={{ color: "var(--color-muted)" }} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people or run a command…"
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              outline: "none",
              color: "var(--color-text)",
              fontSize: 16,
            }}
          />
          <span className="kbd">esc</span>
        </div>

        <div style={{ overflowY: "auto", padding: 8 }}>
          {items.length === 0 && (
            <div style={{ padding: 24, textAlign: "center", color: "var(--color-muted)" }}>
              No matches.
            </div>
          )}
          {items.map((it, i) => {
            const showGroup = it.group !== lastGroup;
            lastGroup = it.group;
            const isActive = i === active;
            return (
              <div key={it.id}>
                {showGroup && (
                  <div
                    style={{
                      fontSize: 10.5,
                      color: "var(--color-faint)",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: 0.6,
                      padding: "10px 10px 4px",
                    }}
                  >
                    {it.group}
                  </div>
                )}
                <button
                  onMouseEnter={() => setActive(i)}
                  onClick={() => it.run()}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 11,
                    width: "100%",
                    padding: "9px 10px",
                    borderRadius: 9,
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                    background: isActive ? "var(--color-surface-2)" : "transparent",
                    color: "var(--color-text)",
                  }}
                >
                  {it.id.startsWith("p-") ? (
                    <span
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: "50%",
                        background: genderColor(
                          (people ?? []).find((p) => `p-${p.pid}` === it.id)?.gender ?? "U",
                        ),
                        color: "#0b0e13",
                        display: "grid",
                        placeItems: "center",
                        fontSize: 10.5,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {initials(it.label)}
                    </span>
                  ) : (
                    <span
                      style={{
                        width: 26,
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                        color: "var(--color-muted)",
                      }}
                    >
                      <Icon name={it.icon} size={16} />
                    </span>
                  )}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 14,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {it.label}
                    </div>
                    {it.hint && (
                      <div style={{ fontSize: 11.5, color: "var(--color-muted)" }}>{it.hint}</div>
                    )}
                  </span>
                  {isActive && <span className="kbd">↵</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
