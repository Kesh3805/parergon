const low = (s) => s.toLowerCase();
/** GitHub takes "Bug" and "bug" for one label. */
export const has = (list, label) => list.some((l) => low(l) === low(label));
export const same = (a, b) => a.length === b.length && a.every((l) => has(b, l));
export const after = (before, add, remove) => [...before.filter((l) => !has(remove, l)), ...add.filter((l) => !has(before, l))];

/**
 * That an issue is closed is kept among its labels, under a name no label can have. So all that holds for a label holds for it:
 * it is shown, edited, signed, left alone when somebody changed it, remembered as a no, and turned round by an undo.
 */
export const closed = (reason) => `\u0001closed:${reason || "unknown"}`;
export const isClosed = (l) => l.startsWith("\u0001closed:");
export const reasonOf = (l) => l.slice(8);
/** GitHub does not always say why an issue is closed. Then it is not said here either. */
const as = (l) => (reasonOf(l) === "unknown" ? "" : ` as ${reasonOf(l).replaceAll("_", " ")}`);
/** A label in words, and a change to one. */
export const words = (l) => (isClosed(l) ? `closed${as(l)}` : l);
export const act = (how, l) => (isClosed(l) ? (how === "add" ? `close${as(l)}` : "reopen") : `${how} "${l}"`);
