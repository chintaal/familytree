import type { Gender } from "@ft/shared";

export function genderColor(g: Gender): string {
  return g === "M"
    ? "var(--color-male)"
    : g === "F"
      ? "var(--color-female)"
      : "var(--color-unknown)";
}

export function genderLabel(g: Gender): string {
  return g === "M" ? "Male" : g === "F" ? "Female" : "Unknown";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Gender as hex for color-mix / SVG fills. */
export function genderHex(g: Gender): string {
  return g === "M" ? "#5b9bd5" : g === "F" ? "#e07a9b" : "#8a93a3";
}

/** Format a partial or ISO date string for display on tree nodes. */
export function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  const s = d.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const dt = new Date(s + "T12:00:00");
    if (!Number.isNaN(dt.getTime()))
      return dt.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  return s;
}

/** Death label — no dod field in the model; show placeholder when deceased. */
export function formatDeath(alive: boolean | null): string {
  if (alive === true) return "—";
  if (alive === false) return "†";
  return "—";
}
