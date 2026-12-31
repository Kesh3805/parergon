/** The same as `box.mjs` for a page that shows how it works: kept in the memory of the page, and nothing in it is a secret. */
const files = new Map();
export const join = (...parts) => parts.join("/");
export const has = (file) => files.has(file);
export const list = (folder) => [...files.keys()].filter((f) => f.startsWith(`${folder}/`)).map((f) => f.slice(folder.length + 1));
export const read = (file) => files.get(file);
export const write = (file, text) => void files.set(file, text);
export const once = (file) => { if (files.has(file)) throw new Error("It is there"); files.set(file, ""); };
/** Two different texts can get the same here. That does for a page to try it on, and for nothing else. */
export const digest = (text) => { let [a, b] = [0xdeadbeef, 0x41c6ce57]; for (const c of text) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); } return ((a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0")).padEnd(64, "0"); };
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const secret = () => hex(24);
export const number = () => hex(4);
export const equal = (a, b) => a === b;
