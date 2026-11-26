import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Person } from "@ft/shared";
import { api } from "../lib/api.ts";
import { genderColor, initials } from "../lib/format.ts";

interface Props {
  placeholder?: string;
  onSelect: (p: Person) => void;
  autoFocus?: boolean;
}

export function PersonSearch({ placeholder = "Search people…", onSelect, autoFocus }: Props) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 180);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const { data } = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.persons(debounced),
    enabled: debounced.trim().length > 0,
  });

  const results = (data ?? []).slice(0, 12);

  return (
    <div className="relative" ref={boxRef} style={{ width: "100%" }}>
      <input
        className="input"
        value={q}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {open && results.length > 0 && (
        <div
          className="card"
          style={{
            position: "absolute",
            top: "110%",
            left: 0,
            right: 0,
            zIndex: 50,
            maxHeight: 360,
            overflowY: "auto",
            padding: 6,
          }}
        >
          {results.map((p) => (
            <button
              key={p.pid}
              onClick={() => {
                onSelect(p);
                setOpen(false);
                setQ("");
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: "100%",
                padding: "8px 10px",
                borderRadius: 8,
                background: "transparent",
                border: "none",
                color: "var(--color-text)",
                cursor: "pointer",
                textAlign: "left",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "var(--color-surface-2)")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
            >
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  flexShrink: 0,
                  background: genderColor(p.gender),
                  color: "#0b0e13",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {initials(p.name)}
              </span>
              <span style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{p.name}</div>
                <div style={{ fontSize: 12, color: "var(--color-muted)" }}>
                  {p.pid}
                  {p.place ? ` · ${p.place}` : ""}
                </div>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
