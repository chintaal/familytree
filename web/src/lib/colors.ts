import type { Gender } from "@ft/shared";
import { genderHex } from "./format.ts";

export type ColorBy = "gender" | "family" | "generation" | "side" | "living";

/** Golden-angle hue rotation — adjacent indices land far apart on the wheel, and the
 * sequence never repeats a hue for a very long time, so distinct families stay distinct
 * even as more clusters are added. Deterministic: same colorIndex always -> same color. */
const GOLDEN_ANGLE = 137.508;

/** Large/interesting clusters (colorIndex 0..11) get a hand-picked hue; the long tail of
 * singleton/near-singleton clusters falls back to a neutral so the canvas doesn't turn
 * into visual noise when most "families" are actually just 1-2 unconnected people. */
const NEUTRAL_TAIL_START = 12;

export function clusterColor(colorIndex: number, theme: "dark" | "light" = "dark"): string {
  if (colorIndex < 0) return theme === "dark" ? "#8a93a3" : "#6b7280";
  if (colorIndex >= NEUTRAL_TAIL_START) {
    // still deterministic per index, just desaturated so it recedes visually
    const hue = (colorIndex * GOLDEN_ANGLE) % 360;
    return theme === "dark"
      ? `oklch(0.55 0.03 ${hue.toFixed(1)})`
      : `oklch(0.6 0.03 ${hue.toFixed(1)})`;
  }
  const hue = (colorIndex * GOLDEN_ANGLE) % 360;
  return theme === "dark"
    ? `oklch(0.72 0.14 ${hue.toFixed(1)})`
    : `oklch(0.55 0.16 ${hue.toFixed(1)})`;
}

/** Perceptual ramp across generations (oldest -> youngest), a warm->cool hue sweep so it
 * reads as an ordered scale rather than a rainbow. */
export function generationColor(
  gen: number,
  maxGen: number,
  theme: "dark" | "light" = "dark",
): string {
  const t = maxGen > 0 ? Math.min(1, Math.max(0, gen / maxGen)) : 0;
  const hue = 250 - t * 190; // 250 (violet/blue, oldest) -> 60 (amber, youngest)
  return theme === "dark"
    ? `oklch(0.72 0.13 ${hue.toFixed(1)})`
    : `oklch(0.55 0.15 ${hue.toFixed(1)})`;
}

const sideHueCache = new Map<string, number>();
export function sideColor(tag: string | null, theme: "dark" | "light" = "dark"): string {
  if (!tag) return theme === "dark" ? "#8a93a3" : "#6b7280";
  let hue = sideHueCache.get(tag);
  if (hue === undefined) {
    let h = 0;
    for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) % 360;
    hue = h;
    sideHueCache.set(tag, hue);
  }
  return theme === "dark"
    ? `oklch(0.72 0.13 ${hue.toFixed(1)})`
    : `oklch(0.55 0.16 ${hue.toFixed(1)})`;
}

export function livingColor(alive: boolean | null, theme: "dark" | "light" = "dark"): string {
  if (alive === true) return "var(--color-good)";
  if (alive === false) return "var(--color-bad)";
  return theme === "dark" ? "#8a93a3" : "#6b7280";
}

export { genderHex };

export interface TintInput {
  gender: Gender;
  alive: boolean | null;
  side: string | null;
  generation?: number;
  clusterId?: number;
  maxGeneration?: number;
}

/** Single entry point PersonNode/viz components call to resolve a node's tint. */
export function resolveTint(
  colorBy: ColorBy,
  input: TintInput,
  theme: "dark" | "light" = "dark",
): string {
  switch (colorBy) {
    case "family":
      return input.clusterId !== undefined
        ? clusterColor(input.clusterId, theme)
        : genderHex(input.gender);
    case "generation":
      return input.generation !== undefined
        ? generationColor(input.generation, input.maxGeneration ?? 8, theme)
        : genderHex(input.gender);
    case "side":
      return sideColor(input.side, theme);
    case "living":
      return livingColor(input.alive, theme);
    case "gender":
    default:
      return genderHex(input.gender);
  }
}
