import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

/** Also read by the script in index.html, which sets the theme before anything is painted. */
const KEY = "parergon.landing.theme";
const DARK = "(prefers-color-scheme: dark)";
type Shown = "light" | "dark";
const listeners = new Set<() => void>();

const system = (): Shown => (matchMedia(DARK).matches ? "dark" : "light");
const shown = (): Shown => (document.documentElement.dataset["theme"] as Shown | undefined) ?? system();
const listen = (listener: () => void) => {
  const query = matchMedia(DARK);
  listeners.add(listener);
  query.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    query.removeEventListener("change", listener);
  };
};

/** What is on the page now. Not known on the server, where the page follows the system by its styles alone. */
export const useTheme = () => useSyncExternalStore<Shown | "system">(listen, shown, () => "system");

/** Choosing what the system has anyway goes back to following it. */
function set(theme: Shown) {
  const follow = theme === system();
  if (follow) delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = theme;
  try {
    if (follow) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    /* Private windows may refuse; the choice then lasts for this page. */
  }
  for (const listener of listeners) listener();
}

let revealing: ViewTransition | undefined;
/** The other theme spreads from the switch that asked for it, where the browser can take a picture of the page first. */
export function changeTheme(from: Element) {
  const change = () => set(shown() === "dark" ? "light" : "dark");
  if (typeof document.startViewTransition !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  revealing?.skipTransition();
  const box = from.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  revealing = document.startViewTransition(() => flushSync(change));
  void revealing.ready.then(
    () => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 420, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }),
    () => {}, // Skipped: the next one is on its way.
  );
}
