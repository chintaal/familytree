import type { Gender } from "@ft/shared";

export function genderColor(g: Gender): string {
  return g === "M" ? "var(--color-male)" : g === "F" ? "var(--color-female)" : "var(--color-unknown)";
}

export function genderLabel(g: Gender): string {
  return g === "M" ? "Male" : g === "F" ? "Female" : "Unknown";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
