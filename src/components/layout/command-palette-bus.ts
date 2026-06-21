/**
 * Tiny dependency-free event bus so any component (e.g. the header search
 * button) can open the global command palette without prop drilling or extra
 * state libraries.
 */
const EVENT = "leadradar:open-command-palette";

export function openCommandPalette(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENT));
  }
}

export function onOpenCommandPalette(handler: () => void): () => void {
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
