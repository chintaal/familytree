import { useEffect, useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { useTheme } from "../lib/theme.ts";
import { CommandPalette } from "./CommandPalette.tsx";
import { Icon, IconLabel, Icons, type AppIconName } from "./icons.tsx";
import { IconNavItem } from "./IconNavItem.tsx";
import { HoverTip } from "./HoverTip.tsx";

const rail: { to: string; label: string; icon: AppIconName; description: string; end?: boolean }[] = [
  {
    to: "/",
    label: "Studio",
    icon: "studio",
    description: "Interactive canvas for graph, tree, and pedigree views",
    end: true,
  },
  {
    to: "/data",
    label: "People",
    icon: "people",
    description: "Browse, search, and edit everyone in your family",
  },
  {
    to: "/path",
    label: "Relate",
    icon: "relate",
    description: "Find how any two people are connected",
  },
  {
    to: "/quality",
    label: "Quality",
    icon: "quality",
    description: "Spot missing dates, genders, and data inconsistencies",
  },
  {
    to: "/import-export",
    label: "Import",
    icon: "importExport",
    description: "Upload your workbook or export to Excel, CSV, or GEDCOM",
  },
];

export function StudioShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggle } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: api.meta });

  const isStudio = location.pathname === "/";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen((o) => !o); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      {/* icon rail */}
      <aside style={{ width: 80, flexShrink: 0, borderRight: "1px solid var(--color-border)", background: "var(--color-surface)", display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 0 14px", gap: 2 }}>
        <HoverTip title="FamilyTree" description="Your family tree workspace — start here">
          <div className="icon-nav-item" style={{ cursor: "default", marginBottom: 4 }}>
            <span className="icon-nav-icon active" style={{ color: "var(--color-primary)" }}>
              <Icons.logo size={24} strokeWidth={1.65} />
            </span>
            <span className="icon-nav-label active">Home</span>
          </div>
        </HoverTip>

        {rail.map((r) => <IconNavItem key={r.to} {...r} />)}

        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
          <IconNavItem
            icon={theme === "dark" ? "themeLight" : "themeDark"}
            label="Theme"
            description="Switch between light and dark appearance"
            onClick={toggle}
          />
        </div>
      </aside>

      {/* main column */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <header style={{ height: 56, flexShrink: 0, borderBottom: "1px solid var(--color-border)", display: "flex", alignItems: "center", gap: 12, padding: "0 16px", background: "var(--color-surface)" }}>
          <button
            onClick={() => setPaletteOpen(true)}
            style={{ display: "flex", alignItems: "center", gap: 10, maxWidth: 420, width: "100%", padding: "8px 12px", borderRadius: 10, background: "var(--color-bg-2)", border: "1px solid var(--color-border)", color: "var(--color-muted)", cursor: "pointer", fontSize: 14 }}
          >
            <Icon name="search" size={16} />
            <span style={{ flex: 1, textAlign: "left" }}>Search people or run a command…</span>
            <span className="kbd">⌘K</span>
          </button>

          <div style={{ flex: 1 }} />

          <div style={{ fontSize: 12.5, color: "var(--color-muted)" }}>
            {meta?.persons != null ? `${meta.persons} people` : ""}
          </div>
          <button className="btn btn-primary" onClick={() => navigate("/?new=1")}>
            <IconLabel name="add" size={15}>Add person</IconLabel>
          </button>
        </header>

        <main style={isStudio
          ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }
          : { flex: 1, minHeight: 0, overflowY: "auto", padding: 24 }}>
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onToggleTheme={toggle} />
    </div>
  );
}
