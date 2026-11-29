const KEY = "ft-recent-focus";
const MAX = 8;

export interface RecentFocusEntry {
  pid: string;
  name: string;
}

export function getRecentFocus(): RecentFocusEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list
          .filter((entry) => typeof entry?.pid === "string" && typeof entry?.name === "string")
          .slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

export function pushRecentFocus(pid: string, name: string): void {
  const list = getRecentFocus().filter((e) => e.pid !== pid);
  list.unshift({ pid, name });
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    // localStorage unavailable (private browsing, quota) — recent history is a
    // convenience feature, safe to silently skip persisting it
  }
}
