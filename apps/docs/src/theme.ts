import type { Theme } from "@parergon/react";

/** Also read by the script in index.html, which sets the theme before anything is painted. */
const KEY = "parergon.docs.theme";
const listeners = new Set<() => void>();

export const getTheme = (): Theme => (document.documentElement.dataset["theme"] as Theme | undefined) ?? "system";

export const onTheme = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setTheme(theme: Theme): void {
  document.documentElement.dataset["theme"] = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* Private windows may refuse; the choice then lasts for this page. */
  }
  for (const listener of listeners) listener();
}
