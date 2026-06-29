import { useEffect, useState } from "react";
import { Outlet, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { useTheme } from "../lib/theme.ts";
import { CommandPalette } from "./CommandPalette.tsx";
import { Icon, IconLabel, Icons, type AppIconName } from "./icons.tsx";

const rail: { to: string; label: string; icon: AppIconName; end?: boolean }[] = [
  { to: "/", label: "Studio", icon: "studio", end: true },
  { to: "/data", label: "People", icon: "people" },
  { to: "/path", label: "Relate", icon: "relate" },
  { to: "/quality", label: "Quality", icon: "quality" },
  { to: "/import-export", label: "Import / Export", icon: "importExport" },
];

function RailLink({ to, label, icon, end }: { to: string; label: string; icon: AppIconName; end?: boolean }) {
  return (
    <NavLink to={to} end={end} title={label}
      style={({ isActive }) => ({
        position: "relative", display: "grid", placeItems: "center", width: 44, height: 44, borderRadius: 12,
        color: isActive ? "var(--color-primary)" : "var(--color-muted)",
        background: isActive ? "var(--color-surface-2)" : "transparent",
        border: isActive ? "1px solid var(--color-border)" : "1px solid transparent",
      })}
    >
      <Icon name={icon} size={20} />
    </NavLink>
  );
}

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
      <aside style={{ width: 64, flexShrink: 0, borderRight: "1px solid var(--color-border)", background: "var(--color-surface)", display: "flex", flexDirection: "column", alignItems: "center", padding: "14px 0", gap: 6 }}>
        <div style={{ marginBottom: 8, color: "var(--color-primary)" }} title="FamilyTree Studio">
          <Icons.logo size={26} strokeWidth={1.65} />
        </div>
        {rail.map((r) => <RailLink key={r.to} {...r} />)}
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
          <button className="icon-btn" onClick={toggle} title="Toggle theme" style={{ width: 44, height: 44, display: "grid", placeItems: "center", color: "var(--color-muted)" }}>
            <Icon name={theme === "dark" ? "themeLight" : "themeDark"} size={18} />
          </button>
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
