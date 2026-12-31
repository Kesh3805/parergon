/** What needs a computer: files and secrets. `box.browser.mjs` has the same for a page, where all of it is gone when the page is. */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export { join };
export const has = existsSync;
export const list = (folder) => { mkdirSync(folder, { recursive: true }); return readdirSync(folder); };
export const read = (file) => readFileSync(file, "utf8");
/** The old text or the new one is there, and never half of one. */
export const write = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(`${file}.new`, text); renameSync(`${file}.new`, file); };
/** Makes an empty file, and throws when it is there. Of two that try, also from two processes, one gets through. */
export const once = (file) => closeSync(openSync(file, "wx"));
export const digest = (text, as = "hex") => createHash("sha256").update(text).digest(as);
export const secret = () => randomBytes(24).toString("base64url");
export const number = () => randomBytes(4).toString("hex");
export const equal = (a, b) => { const [x, y] = [Buffer.from(a, "hex"), Buffer.from(b, "hex")]; return x.length === y.length && timingSafeEqual(x, y); };
