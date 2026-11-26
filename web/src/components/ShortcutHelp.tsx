import { useEffect, useMemo, useState } from "react";
import { getShortcuts } from "../lib/shortcuts.ts";

function keyLabel(key: string): string {
  return key
    .split("+")
    .map((part) => {
      if (part === "arrowup") return "↑";
      if (part === "arrowdown") return "↓";
      if (part === "arrowleft") return "←";
      if (part === "arrowright") return "→";
      if (part === "shift") return "⇧";
      if (part === "escape") return "Esc";
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join(" ");
}

/** Global "?" cheat-sheet — lists every currently registered shortcut, grouped by scope. */
export function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [snapshot, setSnapshot] = useState(() => getShortcuts());

  useEffect(() => {
    if (open) setSnapshot(getShortcuts());
  }, [open]);

  const grouped = useMemo(() => {
    const g = new Map<string, typeof snapshot>();
    for (const s of snapshot) {
      if (!g.has(s.scope)) g.set(s.scope, []);
      g.get(s.scope)!.push(s);
    }
    return [...g.entries()];
  }, [snapshot]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="overlay-in"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        background: "rgba(4,6,10,0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onMouseDown={onClose}
    >
      <div
        className="panel scale-in"
        style={{ width: "min(560px, 92vw)", maxHeight: "76vh", overflowY: "auto", padding: 22 }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 17 }}>Keyboard shortcuts</h2>
          <span className="kbd">esc</span>
        </div>
        {grouped.length === 0 && (
          <div style={{ color: "var(--color-muted)" }}>No shortcuts active on this page.</div>
        )}
        {grouped.map(([scope, entries]) => (
          <div key={scope} style={{ marginBottom: 16 }}>
            <div
              style={{
                fontSize: 11,
                color: "var(--color-faint)",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: 0.6,
                marginBottom: 6,
              }}
            >
              {scope}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {entries.map((s, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    fontSize: 13.5,
                  }}
                >
                  <span style={{ color: "var(--color-text)" }}>{s.description}</span>
                  <span className="kbd" style={{ whiteSpace: "nowrap" }}>
                    {keyLabel(s.key)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
