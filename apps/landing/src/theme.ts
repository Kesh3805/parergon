import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { keep, onChosen, type Choice } from "./switch/choice";
import { reveal } from "./switch/reveal";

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

function set(theme: Choice) {
  if (theme === "system") delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = theme;
  for (const listener of listeners) listener();
}
if (typeof window !== "undefined") onChosen(set);

/** The other theme spreads from the switch that asked for it. */
export function changeTheme(from: Element) {
  const was = shown();
  const show = (theme: Shown) => () => {
    keep(theme);
    flushSync(() => set(theme));
  };
  reveal(from, show(was === "dark" ? "light" : "dark"), show(was));
}
