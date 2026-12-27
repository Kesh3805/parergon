/** Red, green and blue from 0 to 1, and how opaque, of a colour as a browser gives it back. */
function channels(color: string): readonly [light: number, alpha: number] {
  const [r = 0, g = 0, b = 0, a = 1] = (/\(([^)]*)/.exec(color)?.[1]?.replace(/srgb/, "").match(/[\d.]+(e-?\d+)?/g) ?? []).map(Number);
  const top = color.startsWith("rgb") ? 255 : 1;
  return [(0.3 * r + 0.59 * g + 0.11 * b) / top, a];
}

/**
 * Whether an answer already stands in a box of the app's, such as a chat bubble. A card in it would be a box in a box, so
 * the answer is then drawn on the bubble itself. Not on one its words could not be read on.
 */
export function inBubble(el: HTMLElement): boolean {
  const own = el.getBoundingClientRect();
  const words = channels(getComputedStyle(el.querySelector(".prg-message") ?? el).color)[0];
  let boxed = false;
  let up = el.parentElement;
  for (let i = 0; up && up !== document.documentElement; i++, up = up.parentElement) {
    const style = getComputedStyle(up);
    const [light, alpha] = channels(style.backgroundColor);
    const at = up.getBoundingClientRect();
    if (i < 6 && up !== document.body && parseFloat(style.borderTopLeftRadius) >= 6 && (alpha > 0 || parseFloat(style.borderTopWidth) > 0 || style.boxShadow !== "none") && own.left - at.left >= 8 && own.left - at.left <= 64) boxed = true;
    if (alpha > 0.9) return boxed && Math.abs(light - words) > 0.6;
  }
  return boxed && words < 0.4;
}
