import { clearPrimary, selectPrimary } from "../db/features.ts";

/** The profile field selects a primary partner; remove a relationship in the partner panel. */
export function setPrimarySpouse(pid: string, previous: string | null, next: string | null): void {
  if (previous === next) return;
  if (previous) clearPrimary(pid, previous);
  if (next) selectPrimary(pid, next);
}
