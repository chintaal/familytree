import { useEffect } from "react";

export interface ShortcutEntry {
  key: string; // normalized: "f", "shift+arrowup", "[", "?"
  description: string;
  scope: string;
}

interface RegisteredEntry extends ShortcutEntry {
  handler: (e: KeyboardEvent) => void;
}

const registry = new Map<string, RegisteredEntry>();
let idCounter = 0;

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SELECT" ||
      el.isContentEditable)
  );
}

/** Normalizes a KeyboardEvent into the same "shift+arrowup" style id used for registration. */
export function eventKeyId(e: KeyboardEvent): string {
  const parts: string[] = [];
  // Printable punctuation already encodes Shift in e.key (for example ?).
  if (e.shiftKey && (e.key.length > 1 || /^[a-z]$/i.test(e.key))) parts.push("shift");
  if (e.ctrlKey) parts.push("ctrl");
  if (e.metaKey) parts.push("meta");
  if (e.altKey) parts.push("alt");
  parts.push(e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase());
  return parts.join("+");
}

export function registerShortcut(
  scope: string,
  key: string,
  description: string,
  handler: (e: KeyboardEvent) => void,
): () => void {
  const id = `s${idCounter++}`;
  registry.set(id, { key, description, scope, handler });
  return () => {
    registry.delete(id);
  };
}

/** Snapshot for the "?" help overlay. Not fully reactive — shortcuts are stable enough
 * per-page that reading on open (rather than subscribing) is sufficient. */
export function getShortcuts(): ShortcutEntry[] {
  return [...registry.values()].map(({ key, description, scope }) => ({ key, description, scope }));
}

/** Mount once (StudioShell). Ignores keystrokes while typing in a form field; the first
 * matching registered handler wins so page-specific bindings can shadow nothing global. */
export function installShortcutListener(): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target) || document.querySelector("dialog[open]")) return;
    if (e.metaKey || e.ctrlKey) return; // never hijack browser/OS chords
    const id = eventKeyId(e);
    for (const entry of registry.values()) {
      if (entry.key === id) {
        e.preventDefault();
        entry.handler(e);
        return;
      }
    }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}

/** Register a shortcut for the lifetime of the calling component. */
export function useShortcut(
  scope: string,
  key: string,
  description: string,
  handler: (e: KeyboardEvent) => void,
  deps: unknown[] = [],
): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => registerShortcut(scope, key, description, handler), deps);
}
