/** What a page does once it is in the browser: brings its examples to life, and search, theme and copy. */
import "@fontsource-variable/familjen-grotesk";
import "@parergon/react/styles.css";
import "@parergon/react/extras.css";
import "@parergon/react/packs.css";
import "@parergon/react/agents.css";
import "@parergon/react/runs.css";
import "@parergon/react/gate.css";
import "@parergon/react/viz.css";
import "@parergon/react/grid.css";
import "@parergon/react/experience.css";
import "./docs.css";
import { createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { getTheme, setTheme } from "./theme";

const examples = import.meta.glob<{ default: ComponentType }>("./examples/*.tsx");
const root = document.body.dataset["root"] ?? "/";
const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Examples. The HTML already shows each one; the working one takes its place when it comes near. */

async function enliven(el: HTMLElement) {
  const key = el.dataset["live"]!;
  if (el.querySelector(".prg-markdown")) {
    const [{ setMarkdown }, { Markdown }] = await Promise.all([import("./host"), import("@parergon/react/markdown")]);
    setMarkdown(Markdown);
  }
  const element = key.startsWith("c:")
    ? createElement((await import("./demos")).ComponentDemo, { type: key.slice(2) })
    : // The site's theme and brand, also for an example that has no provider of its own.
      createElement((await import("./host")).ParergonProvider, { children: createElement((await examples[`./examples/${key}.tsx`]!()).default) });
  // React keeps what is there until its first version is whole, so nothing blinks.
  createRoot(el).render(element);
  el.dataset["ready"] = "";
}
const near = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      near.unobserve(e.target);
      void enliven(e.target as HTMLElement);
    }
  },
  { rootMargin: "400px" },
);
for (const el of all("[data-live]")) near.observe(el);

/* Theme */

const showTheme = () => {
  const theme = getTheme();
  for (const b of all("[data-set-theme]")) b.setAttribute("aria-pressed", String(b.dataset["setTheme"] === theme));
  for (const m of all("[data-parergon-theme]")) m.dataset["parergonTheme"] = theme;
};
showTheme();

/* Search */

interface Entry {
  readonly t: string;
  readonly d: string;
  readonly u: string;
  readonly in?: string;
}
const dialog = document.querySelector<HTMLDialogElement>("dialog.search")!;
const input = dialog.querySelector("input")!;
const hits = document.getElementById("hits")!;
const none = dialog.querySelector<HTMLElement>(".none")!;
let reveal: ViewTransition | undefined;
let index: readonly Entry[] | undefined;
let picked = 0;

const hrefOf = (u: string) => {
  const [path = "", hash] = u.split("#");
  return `${root}${path}${path ? "/" : ""}${hash ? `#${hash}` : ""}`;
};
/** Every word typed must be there; a title counts for more than a description. */
function find(query: string): readonly Entry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return index!.filter((e) => !e.in && !e.u.includes("/"));
  const score = (e: Entry) => {
    const title = e.t.toLowerCase();
    const text = `${title} ${e.in ?? ""} ${e.d}`.toLowerCase();
    if (!words.every((w) => text.includes(w))) return 0;
    return (title === words.join(" ") ? 8 : title.startsWith(words[0]!) ? 4 : words.every((w) => title.includes(w)) ? 2 : 1) + (e.in ? 0 : 0.5);
  };
  return index!
    .map((e) => [score(e), e] as const)
    .filter(([n]) => n > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 12)
    .map(([, e]) => e);
}
const choose = (n: number) => {
  const items = [...hits.children] as HTMLElement[];
  picked = items.length ? (n + items.length) % items.length : 0;
  items.forEach((a, i) => a.setAttribute("aria-selected", String(i === picked)));
  items[picked]?.scrollIntoView({ block: "nearest" });
  if (items[picked]) input.setAttribute("aria-activedescendant", items[picked]!.id);
  else input.removeAttribute("aria-activedescendant");
};
/** Puts the text in, with each word that was typed marked. Text only: nothing in it is read as HTML. */
const marked = (el: HTMLElement, text: string, words: readonly string[]) => {
  const pattern = words.length ? new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi") : undefined;
  el.replaceChildren(
    // Split on a group, so every odd piece is a match.
    ...(pattern ? text.split(pattern) : [text]).flatMap((part, i): Node[] => {
      if (!part) return [];
      if (i % 2 === 0) return [document.createTextNode(part)];
      const m = document.createElement("mark");
      m.textContent = part;
      return [m];
    }),
  );
};
const list = () => {
  if (!index) return;
  const found = find(input.value);
  const words = [...new Set(input.value.toLowerCase().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
  hits.replaceChildren(
    ...found.map((e, i) => {
      const a = document.createElement("a");
      a.id = `hit-${i}`;
      a.setAttribute("role", "option");
      a.href = hrefOf(e.u);
      a.tabIndex = -1;
      const title = document.createElement("b");
      marked(title, e.t, words);
      const where = document.createElement("span");
      marked(where, e.in ?? e.d, words);
      a.append(title, where);
      a.addEventListener("pointermove", () => i !== picked && choose(i));
      return a;
    }),
  );
  none.textContent = found.length ? "" : `Nothing found for “${input.value.trim()}”.`;
  choose(0);
};
let loading: Promise<readonly Entry[]> | undefined;
/** Asked for as soon as the pointer nears the button, so the list is there when the box is. */
const loadIndex = () => (loading ??= fetch(`${root}search.json`).then((r) => r.json() as Promise<Entry[]>));
for (const b of all("[data-find]")) for (const on of ["pointerenter", "focus", "touchstart"]) b.addEventListener(on, () => void loadIndex().catch(() => (loading = undefined)), { passive: true });
async function openSearch() {
  if (dialog.open) return;
  dialog.showModal();
  input.select();
  if (!index) {
    try {
      index = await loadIndex();
    } catch {
      loading = undefined;
      none.textContent = "Search could not be loaded. Check your connection and try again.";
      return;
    }
  }
  list();
}
input.addEventListener("input", list);
input.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    choose(picked + (e.key === "ArrowDown" ? 1 : -1));
  } else if (e.key === "Enter") {
    e.preventDefault();
    (hits.children[picked] as HTMLElement | undefined)?.click();
  }
});
hits.addEventListener("click", () => dialog.close());
// A search box uses the first Escape to empty itself; here it closes the search at once.
input.addEventListener("keydown", (e) => e.key === "Escape" && (e.preventDefault(), dialog.close()));
dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    void openSearch();
  }
});
if (/Mac|iPhone|iPad/.test(navigator.platform)) for (const k of all(".find kbd")) k.textContent = "⌘K";

/* Buttons on the page */

const rail = document.querySelector<HTMLElement>(".rail")!;
const menuButton = rail.querySelector<HTMLElement>(".menu")!;
const showMenu = (open: boolean) => {
  rail.toggleAttribute("data-open", open);
  menuButton.setAttribute("aria-expanded", String(open));
  // It opens where the reader is, not at the top of the list.
  const panel = rail.querySelector<HTMLElement>(".panel");
  const here = panel?.querySelector<HTMLElement>("#map [aria-current]");
  if (open && panel && here && panel.scrollHeight > panel.clientHeight) panel.scrollTop += here.getBoundingClientRect().top - panel.getBoundingClientRect().top - panel.clientHeight / 2;
};
addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !rail.hasAttribute("data-open")) return;
  showMenu(false);
  menuButton.focus();
});
document.addEventListener("click", (event) => {
  const at = (selector: string) => (event.target as HTMLElement).closest<HTMLElement>(selector);
  const theme = at("[data-set-theme]")?.dataset["setTheme"] as "light" | "dark" | "system" | undefined;
  if (theme) {
    const apply = () => {
      setTheme(theme);
      showTheme();
    };
    if ("startViewTransition" in document && !still()) {
      // The other theme spreads from the switch that asked for it.
      const box = at("[data-set-theme]")!.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.documentElement.dataset["reveal"] = "";
      const now = (reveal = document.startViewTransition(apply));
      void now.ready.then(
        () => document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 420, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }),
        () => {},
      );
      void now.finished.finally(() => reveal === now && delete document.documentElement.dataset["reveal"]);
    } else apply();
  }
  if (at("[data-find]")) void openSearch();
  const menu = at(".menu");
  if (menu) showMenu(!rail.hasAttribute("data-open"));
  else if (!at(".panel")) showMenu(false);
  // A part chosen from the folded list closes it, so the page under it does not move after the jump.
  const part = at(".contents a");
  if (part) part.closest("details")!.open = false;
  const more = at("[data-more]");
  if (more) {
    const figure = more.closest("figure")!;
    figure.removeAttribute("data-long");
    figure.querySelector("pre")!.focus({ preventScroll: true });
    more.remove();
  }
  const copy = at("[data-copy]");
  if (copy) {
    const said = (text: string) => {
      copy.textContent = text;
      setTimeout(() => (copy.textContent = "Copy"), 1600);
    };
    navigator.clipboard.writeText(copy.closest("figure")!.querySelector("pre")!.textContent ?? "").then(
      () => said("Copied"),
      () => said("Copy failed"),
    );
  }
});

/* The side column keeps its place from page to page. */

const PLACE = "parergon.docs.rail";
const map = document.getElementById("map")!;
map.scrollTop = Number(sessionStorage.getItem(PLACE) ?? 0);
const here = map.querySelector<HTMLElement>("[aria-current]");
if (here && (here.offsetTop < map.scrollTop || here.offsetTop + here.offsetHeight > map.scrollTop + map.clientHeight)) map.scrollTop = here.offsetTop - map.clientHeight / 2;
addEventListener("pagehide", () => sessionStorage.setItem(PLACE, String(map.scrollTop)));

/* "On this page" marks the part being read. */

const marks = all<HTMLAnchorElement>(".toc a");
if (marks.length) {
  const parts = marks.map((a) => document.getElementById(a.hash.slice(1))!);
  let waiting = false;
  const read = () => {
    waiting = false;
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const passed = parts.filter((p) => p.getBoundingClientRect().top < 140).length;
    const at = atEnd && scrollY > 0 ? parts.length - 1 : Math.max(0, passed - 1);
    marks.forEach((a, i) => (i === at ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  };
  addEventListener(
    "scroll",
    () => {
      if (!waiting) requestAnimationFrame(read);
      waiting = true;
    },
    { passive: true },
  );
  read();
}
