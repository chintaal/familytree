import { useCallback, useEffect, useState } from "react";

export type Theme = "dark" | "light";

const KEY = "ft-theme";

function apply(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

function initial(): Theme {
  const saved = localStorage.getItem(KEY) as Theme | null;
  if (saved === "dark" || saved === "light") return saved;
  return "dark";
}

/** App-wide light/dark theme, persisted to localStorage and reflected on <html>. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initial);

  useEffect(() => {
    apply(theme);
    localStorage.setItem(KEY, theme);
  }, [theme]);

  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);

  return { theme, setTheme, toggle };
}
