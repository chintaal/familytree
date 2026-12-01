import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { genderColor, initials } from "../lib/format.ts";

interface Props {
  value: string | null;
  valueName?: string | null;
  onChange: (pid: string | null, name: string | null) => void;
  placeholder?: string;
  excludePid?: string;
}

/** Typeahead that resolves to a single person id; shows the current pick as a chip. */
export function PersonPicker({
  value,
  valueName,
  onChange,
  placeholder = "Search…",
  excludePid,
}: Props) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 160);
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
    enabled: open && debounced.trim().length > 0,
  });
  const { data: selected } = useQuery({
    queryKey: ["person", value],
    queryFn: () => api.person(value!),
    enabled: !!value && !valueName,
  });

  const results = (data ?? []).filter((p) => p.pid !== excludePid).slice(0, 8);

  if (value) {
    const name = valueName || selected?.name;
    return (
      <div
        className="input"
        style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px 6px 10px" }}
      >
        <span
          style={{
            flex: 1,
            fontWeight: 600,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {name || value}
        </span>
        {name && <span style={{ fontSize: 11, color: "var(--color-faint)" }}>{value}</span>}
        <button
          type="button"
          className="icon-btn"
          style={{ width: 24, height: 24, fontSize: 13 }}
          onClick={() => onChange(null, null)}
          title="Clear"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <div ref={boxRef} style={{ position: "relative" }}>
      <input
        className="input"
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {open && results.length > 0 && (
        <div
          className="panel scale-in"
          style={{
            position: "absolute",
            top: "108%",
            left: 0,
            right: 0,
            zIndex: 60,
            maxHeight: 260,
            overflowY: "auto",
            padding: 6,
          }}
        >
          {results.map((p) => (
            <button
              key={p.pid}
              type="button"
              onClick={() => {
                onChange(p.pid, p.name);
                setQ("");
                setOpen(false);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                width: "100%",
                padding: "7px 9px",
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
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  background: genderColor(p.gender),
                  color: "#0b0e13",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 10,
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {initials(p.name)}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{p.name}</div>
                <div style={{ fontSize: 11, color: "var(--color-muted)" }}>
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
