/** What is on npm, from docs/released.json: this repository is ahead of it from one release to the next. */
import { version } from "../../../docs/released.json";

export const RELEASED = version;

const parts = (v: string) => v.split(/[.-]/).map((p) => (/^\d+$/.test(p) ? Number(p) : p));
/** Whether version `a` comes before `b`. A finished version comes after its alphas. */
export function before(a: string, b: string): boolean {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const [m, n] = [x[i], y[i]];
    if (m === n) continue;
    if (m === undefined || n === undefined) return i >= 3 ? n === undefined : m === undefined;
    return typeof m === typeof n ? m < n : typeof m === "number";
  }
  return false;
}

/**
 * Fills in `{{released}}`, and keeps what stands between `{{before 0.1.0-alpha.2}}` and `{{/before}}` only until npm has
 * that version. A note about what a reader cannot have yet goes away by itself.
 */
export const asOf = (text: string, released = RELEASED): string =>
  text.replace(/\{\{before ([\w.-]+)\}\}([^]*?)\{\{\/before\}\}/g, (_, version: string, note: string) => (before(released, version) ? note : "")).replaceAll("{{released}}", released);
