/** The theme a reader chose, one for the front page, the docs, the Showcase and the Studio: they share an address, so they share this. */
export type Choice = "light" | "dark" | "system";

/** Also read by the script in each site's index.html, which sets the theme before anything is painted. */
const KEY = "parergon.theme";

/** Until something is chosen, the system decides. */
export function chosen(): Choice {
  try {
    const kept = localStorage.getItem(KEY);
    return kept === "light" || kept === "dark" ? kept : "system";
  } catch {
    return "system";
  }
}

export function keep(theme: Choice): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* Private windows may refuse; the choice then lasts for this page. */
  }
}

/** Tells a page what was chosen on another: in a second tab, or before the reader pressed Back to a page the browser had kept as it was. */
export function onChosen(tell: (theme: Choice) => void): () => void {
  const other = (e: StorageEvent) => e.key === KEY && tell(chosen());
  const back = (e: PageTransitionEvent) => e.persisted && tell(chosen());
  addEventListener("storage", other);
  addEventListener("pageshow", back);
  return () => {
    removeEventListener("storage", other);
    removeEventListener("pageshow", back);
  };
}
