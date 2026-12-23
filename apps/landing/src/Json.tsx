/** JSON and code in light colour. Built as elements, so nothing is parsed as HTML. */
import type { ReactNode } from "react";

const TOKEN = /("[^"\n]*"(?=:))|("[^"\n]*")|(<\/?[A-Z]\w*|(?<!=)\/?>)|\b(import|from|const|export)\b|(\w+)(?=:\s)|(\w+)(?==\{)/g;
const KINDS = ["key", "str", "tag", "word", "key", "key"] as const;

export function coloured(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of code.matchAll(TOKEN)) {
    const i = m.slice(1).findIndex((g) => g !== undefined);
    if (m.index > at) out.push(code.slice(at, m.index));
    out.push(
      <span key={m.index} className={`t-${KINDS[i]}`}>
        {m[0]}
      </span>,
    );
    at = m.index + m[0].length;
  }
  out.push(code.slice(at));
  return out;
}

/** An object two spaces in, with whatever fits kept on one line. */
export function pretty(value: unknown, room: number, pad = ""): string {
  const flat = JSON.stringify(value);
  if (flat.length <= room - pad.length || typeof value !== "object" || value === null) return flat.replace(/("(?:[^"\\]|\\.)*")|([:,])/g, (_, s, p) => s ?? `${p} `);
  const deeper = `${pad}  `;
  const inside = Array.isArray(value) ? value.map((v) => deeper + pretty(v, room, deeper)) : Object.entries(value).map(([k, v]) => `${deeper}"${k}": ${pretty(v, room, deeper)}`);
  const [open, close] = Array.isArray(value) ? "[]" : "{}";
  return `${open}\n${inside.join(",\n")}\n${pad}${close}`;
}

export function Json({ label, value }: { readonly label: string; readonly value: unknown }) {
  return (
    <pre tabIndex={0} role="region" aria-label={label}>
      <code>{coloured(pretty(value, 64))}</code>
    </pre>
  );
}
