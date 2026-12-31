const low = (s) => s.toLowerCase();
/** GitHub takes "Bug" and "bug" for one label. */
export const has = (list, label) => list.some((l) => low(l) === low(label));
export const same = (a, b) => a.length === b.length && a.every((l) => has(b, l));
export const after = (before, add, remove) => [...before.filter((l) => !has(remove, l)), ...add.filter((l) => !has(before, l))];
