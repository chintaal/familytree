import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MoreHorizontal, User, GitBranch, Network, Link2, Pencil, Copy } from "lucide-react";
import { personUrl, focusInView, relateUrl } from "../lib/links.ts";

interface Props {
  pid: string;
  name?: string;
  /** Icon-only trigger by default; pass "row" to render a full-width menu item look. */
  variant?: "icon" | "row";
}

/** Every person mention across the app gets this: Open profile / pivot views /
 * relate / edit / copy link — one menu, wired the same way everywhere. */
export function PersonContextMenu({ pid, variant = "icon" }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const go = (url: string) => {
    setOpen(false);
    navigate(url);
  };

  const copyLink = async () => {
    setOpen(false);
    try {
      await navigator.clipboard.writeText(window.location.origin + personUrl(pid));
    } catch {
      // clipboard permission denied — silently ignore, non-critical convenience action
    }
  };

  const items: { icon: React.ReactNode; label: string; action: () => void }[] = [
    { icon: <User size={13} />, label: "Open profile", action: () => go(personUrl(pid)) },
    {
      icon: <GitBranch size={13} />,
      label: "Focus in tree",
      action: () => go(focusInView(pid, "tree")),
    },
    {
      icon: <Network size={13} />,
      label: "Focus in pedigree",
      action: () => go(focusInView(pid, "pedigree")),
    },
    {
      icon: <GitBranch size={13} style={{ transform: "rotate(90deg)" }} />,
      label: "Focus in graph",
      action: () => go(focusInView(pid, "graph")),
    },
    { icon: <Link2 size={13} />, label: "Relate to…", action: () => go(relateUrl(pid)) },
    { icon: <Pencil size={13} />, label: "Edit", action: () => go(`${personUrl(pid)}?edit=1`) },
    { icon: <Copy size={13} />, label: "Copy link", action: copyLink },
  ];

  return (
    <div
      ref={ref}
      style={{ position: "relative", display: "inline-block" }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={variant === "icon" ? "icon-btn" : "btn btn-ghost btn-sm"}
        style={variant === "icon" ? { width: 24, height: 24 } : undefined}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Person actions"
        title="Person actions"
      >
        <MoreHorizontal size={variant === "icon" ? 14 : 13} strokeWidth={2} />
      </button>
      {open && (
        <div
          className="panel scale-in"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            right: 0,
            width: 190,
            padding: 6,
            zIndex: 60,
            display: "flex",
            flexDirection: "column",
            gap: 1,
          }}
        >
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ justifyContent: "flex-start", gap: 8, width: "100%", fontWeight: 500 }}
              onClick={it.action}
            >
              {it.icon}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
