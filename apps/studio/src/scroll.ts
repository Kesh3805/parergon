/**
 * Bring `el` into view inside `container` only. Element.scrollIntoView also scrolls every
 * scrollable ancestor (the chat included) and forces a full-page layout; measured during a
 * streamed answer it blocked the main thread for 1.5 s, so the Studio never uses it.
 */
export function revealWithin(container: HTMLElement | null, el: Element | null | undefined, axis: "y" | "x" = "y"): void {
  if (!container || !el) return;
  const c = container.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (axis === "y") {
    if (r.top < c.top) container.scrollTop -= c.top - r.top;
    else if (r.bottom > c.bottom) container.scrollTop += r.bottom - c.bottom;
  } else if (r.left < c.left) container.scrollLeft -= c.left - r.left;
  else if (r.right > c.right) container.scrollLeft += r.right - c.right;
}
