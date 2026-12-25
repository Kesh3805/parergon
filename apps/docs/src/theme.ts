import type { Theme } from "@parergon/react";

const listeners = new Set<() => void>();

export const getTheme = (): Theme => (document.documentElement.dataset["theme"] as Theme | undefined) ?? "system";

export const onTheme = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setTheme(theme: Theme): void {
  document.documentElement.dataset["theme"] = theme;
  for (const listener of listeners) listener();
}
