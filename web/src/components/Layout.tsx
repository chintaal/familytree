import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { PersonSearch } from "./PersonSearch.tsx";
import { Icon, Icons, type AppIconName } from "./icons.tsx";

const nav: { to: string; label: string; icon: AppIconName; end?: boolean }[] = [
  { to: "/", label: "Dashboard", icon: "dashboard", end: true },
  { to: "/data", label: "All People", icon: "people" },
  { to: "/graph", label: "Family Graph", icon: "graph" },
  { to: "/path", label: "How Related?", icon: "relate" },
  { to: "/quality", label: "Data Quality", icon: "quality" },
  { to: "/import-export", label: "Import / Export", icon: "importExport" },
];

export function Layout() {
  const navigate = useNavigate();
  const { data: meta } = useQuery({ queryKey: ["meta"], queryFn: api.meta });

  return (
    <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
      <aside
        style={{
          width: 248, flexShrink: 0, borderRight: "1px solid var(--color-border)",
          background: "var(--color-surface)", display: "flex", flexDirection: "column", padding: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 22, padding: "4px 6px" }}>
          <span style={{ color: "var(--color-primary)" }}>
            <Icons.logo size={26} strokeWidth={1.65} />
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, letterSpacing: 0.2 }}>Family Tree</div>
            <div style={{ fontSize: 11, color: "var(--color-muted)" }}>
              {meta?.persons ?? "…"} people
            </div>
          </div>
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              style={({ isActive }) => ({
                display: "flex", alignItems: "center", gap: 10, padding: "10px 12px",
                borderRadius: 10, fontWeight: 600, fontSize: 14,
                background: isActive ? "var(--color-surface-2)" : "transparent",
                color: isActive ? "var(--color-primary)" : "var(--color-text)",
              })}
            >
              <Icon name={n.icon} size={18} style={{ flexShrink: 0, opacity: 0.85 }} />
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div style={{ marginTop: "auto", fontSize: 11, color: "var(--color-muted)", padding: 6 }}>
          {meta?.sourceFilename ? (
            <>Source: {meta.sourceFilename}</>
          ) : (
            <>No workbook imported yet</>
          )}
        </div>
      </aside>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <header
          style={{
            height: 60, flexShrink: 0, borderBottom: "1px solid var(--color-border)",
            display: "flex", alignItems: "center", gap: 16, padding: "0 22px",
            background: "var(--color-surface)",
          }}
        >
          <div style={{ maxWidth: 460, width: "100%" }}>
            <PersonSearch onSelect={(p) => navigate(`/person/${p.pid}`)} />
          </div>
        </header>

        <main style={{ flex: 1, overflowY: "auto", padding: 24 }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
