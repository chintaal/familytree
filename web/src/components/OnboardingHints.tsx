import { useState } from "react";
import { Sparkles, X } from "lucide-react";

const KEY = "ft-onboarding-dismissed";

const TIPS = [
  {
    title: "Search anything",
    body: "Press ⌘K (or /) to search people or jump to any view instantly.",
  },
  {
    title: "Every shortcut, one key away",
    body: "Press ? anywhere to see the full list of keyboard shortcuts.",
  },
  {
    title: "Color by family",
    body: 'Open the View menu and try "Color by: Family" or "Generation" to see the tree differently.',
  },
  {
    title: "Try another tree layout",
    body: "Use the Tree layout picker to switch between Family Branches, Hourglass, Ancestors, and Descendants.",
  },
];

/** One-time coach-mark card shown on first visit, dismissible forever via localStorage. */
export function OnboardingHints() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // localStorage unavailable — dismissal just won't persist across reloads
    }
  };

  return (
    <div
      className="panel scale-in no-print"
      style={{ position: "absolute", bottom: 68, right: 16, width: 300, padding: 16, zIndex: 25 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <Sparkles size={16} style={{ color: "var(--color-accent)" }} />
        <strong style={{ fontSize: 13.5, flex: 1 }}>Welcome to your family tree</strong>
        <button
          className="icon-btn"
          style={{ width: 22, height: 22 }}
          onClick={dismiss}
          title="Dismiss"
        >
          <X size={13} />
        </button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {TIPS.map((t) => (
          <div key={t.title}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{t.title}</div>
            <div style={{ fontSize: 11.5, color: "var(--color-muted)", marginTop: 1 }}>
              {t.body}
            </div>
          </div>
        ))}
      </div>
      <button
        className="btn btn-primary btn-sm"
        style={{ marginTop: 12, width: "100%" }}
        onClick={dismiss}
      >
        Got it
      </button>
    </div>
  );
}
