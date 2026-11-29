import { useCallback, useEffect, useState } from "react";

export type Theme = "dark" | "light";

const KEY = "ft-theme";

function apply(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

function initial(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // The app can still use a session-only theme.
  }
  return "light";
}

/** App-wide light/dark theme, persisted to localStorage and reflected on <html>. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initial);

  useEffect(() => {
    apply(theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // Browser storage may be disabled or full.
    }
  }, [theme]);

  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);

  return { theme, setTheme, toggle };
}
