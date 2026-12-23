/** JSON and code in light colour. Built as elements, so nothing is parsed as HTML. */
import { memo, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { pretty } from "./format";

const TOKEN = /("(?:[^"\\\n]|\\.)*"(?=\s*:))|("(?:[^"\\\n]|\\.)*")|(<\/?[A-Z]\w*|(?<!=)\/?>)|\b(import|from|const|export)\b|(\w+)(?=:\s)|(\w+)(?==\{)/g;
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

/** One line of the text being typed. Only a line that changed is coloured again. */
const Line = memo(function Line({ text, from, to }: { readonly text: string; readonly from?: number | undefined; readonly to?: number | undefined }) {
  if (from === undefined) return <>{coloured(text)}</>;
  return (
    <>
      <span>{coloured(text.slice(0, from))}</span>
      <span className="off">{text.slice(from, to)}</span>
      <span>{coloured(text.slice(from).slice(to! - from))}</span>
    </>
  );
});

/** The text of the box in colour, with the place that is wrong marked. */
export function Typed({ text, off }: { readonly text: string; readonly off?: { readonly at: number; readonly to: number } | undefined }) {
  let start = 0;
  return text.split(/(?<=\n)/).map((line, i) => {
    const at = start;
    start += line.length;
    const here = off && off.at >= at && off.at < start;
    return <Line key={i} text={line} {...(here ? { from: off.at - at, to: off.to - at } : {})} />;
  });
}

/** Copies what is beside it, and says so for a moment. */
export function Copy({ label, text }: { readonly label: string; readonly text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" className="copy" aria-label={copied ? "Copied" : label} data-copied={copied || undefined} onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <g className="two">
          <rect x="7" y="7" width="9.5" height="9.5" rx="2.8" />
          <path d="M13 4.6a2.4 2.4 0 0 0-2.2-1.4H5.9a2.7 2.7 0 0 0-2.7 2.7v4.9A2.4 2.4 0 0 0 4.6 13" />
        </g>
        <path className="tick" d="M4.5 10.6l3.7 3.7 7.3-8" />
      </svg>
      <span className="sr" role="status">
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}

/** A box of code, with the line that holds `point` lit. A line too long for it goes on under its own indent, so the box never scrolls sideways. */
export function Code({ label, code, point }: { readonly label: string; readonly code: string; readonly point?: string }) {
  return (
    <pre tabIndex={0} role="region" aria-label={label}>
      <code>
        {code.split(/(?<=\n)/).map((line, i) => (
          <span key={i} className="line" data-point={(point !== undefined && line.includes(point)) || undefined} style={{ "--in": line.search(/\S|$/) } as CSSProperties}>
            {coloured(line)}
          </span>
        ))}
      </code>
    </pre>
  );
}

export function Json({ label, value }: { readonly label: string; readonly value: unknown }) {
  return <Code label={label} code={pretty(value, 64)} />;
}
