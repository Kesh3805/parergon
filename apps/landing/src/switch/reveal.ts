import "./reveal.css";

interface Running {
  readonly transition: ViewTransition;
  /** Turns round where it is, for a second press before the first has finished. */
  turn?: () => void;
}
let running: Running | undefined;

/** Changes every colour in one step, with nothing left to fade behind the rest. For a change asked for by keyboard. */
export function atOnce(change: () => void): void {
  const root = document.documentElement;
  root.dataset["reveal"] = "";
  change();
  root.getAnimations({ subtree: true }); // Styles are settled here, while nothing may fade.
  if (!running) delete root.dataset["reveal"];
}

/**
 * The other theme spreads like light from the switch that asked for it (reveal.css has its soft edge).
 * `change` must have changed the page by the time it returns. With `undo`, a press on the way turns the light round.
 */
export function reveal(from: Element, change: () => void, undo?: () => void): void {
  if (typeof document.startViewTransition !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return atOnce(change);
  if (undo && running?.turn) return running.turn();
  running?.transition.skipTransition();

  const root = document.documentElement;
  const box = from.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const soft = far * 0.4;

  const now: Running = {
    transition: document.startViewTransition(() => {
      // Set here and not before: the change restyles the whole page anyway, and once is enough.
      root.style.cssText += `;--reveal-x:${x}px;--reveal-y:${y}px;--reveal-soft:${soft}px`;
      root.dataset["reveal"] = "";
      change();
    }),
  };
  running = now;
  // Until the light has crossed the page, a press on the switch is given to the page itself.
  const press = (e: MouseEvent) => {
    if (e.target === root && e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom) now.turn?.();
  };
  addEventListener("click", press);
  void now.transition.ready.then(
    () => {
      const light = root.animate({ "--reveal": [`${-soft * 0.8}px`, `${far}px`] } as PropertyIndexedKeyframes, { duration: 640, easing: "cubic-bezier(0.35, 0.15, 0.5, 0.95)", fill: "both", pseudoElement: "::view-transition-new(root)" });
      if (!undo) return;
      let back = false;
      now.turn = () => {
        back = !back;
        light.reverse();
      };
      // The light is out, so nobody sees the page under it change back.
      light.addEventListener("finish", () => {
        delete now.turn;
        if (back) undo();
      });
    },
    () => {}, // Skipped: the next one is on its way.
  );
  void now.transition.finished.finally(() => {
    removeEventListener("click", press);
    if (running !== now) return;
    running = undefined;
    delete root.dataset["reveal"];
  });
}
