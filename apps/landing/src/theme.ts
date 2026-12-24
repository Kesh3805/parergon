import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { reveal } from "./switch/reveal";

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

/** The other theme spreads from the switch that asked for it. */
export function changeTheme(from: Element) {
  const was = shown();
  const show = (theme: Shown) => () => flushSync(() => set(theme));
  reveal(from, show(was === "dark" ? "light" : "dark"), show(was));
}
