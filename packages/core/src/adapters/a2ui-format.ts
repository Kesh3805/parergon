/**
 * The A2UI 1.0 basic catalog's text functions: formatString, formatNumber, formatCurrency,
 * formatDate and pluralize. Parsed by hand; nothing is ever evaluated as code.
 */
export interface TextFormat {
  readonly locale: string;
  /** IANA zone for instants. Dates written without an offset are shown exactly as written. */
  readonly timeZone: string | undefined;
}

export type Expression =
  | { readonly kind: "literal"; readonly value: unknown }
  | { readonly kind: "path"; readonly path: string }
  | { readonly kind: "call"; readonly name: string; readonly args: { readonly [name: string]: Expression } };

const MAX_NESTING = 8;
const SPACE = /\s*/y;
const NAME = /[A-Za-z@_][A-Za-z0-9_]*/y;
const NUMBER = /-?\d+(?:\.\d+)?(?=\s*[,)}])/y;
const PATH = /[^\s,(){}'"$]+/y;

/** Parses a formatString template, or returns undefined when its syntax is not understood. */
export function parseTemplate(source: string): readonly Expression[] | undefined {
  const out: Expression[] = [];
  let at = 0;
  let text = "";
  const match = (pattern: RegExp): string | undefined => {
    pattern.lastIndex = at;
    const found = pattern.exec(source)?.[0];
    at += found?.length ?? 0;
    return found;
  };
  const eat = (token: string): boolean => {
    match(SPACE);
    if (!source.startsWith(token, at)) return false;
    at += token.length;
    return true;
  };
  const flush = () => {
    if (text) out.push({ kind: "literal", value: text });
    text = "";
  };

  const quoted = (): Expression | undefined => {
    const quote = source[at++];
    let value = "";
    for (; at < source.length && source[at] !== quote; at++) {
      if (source[at] === "\\" && at + 1 < source.length) at++;
      value += source[at];
    }
    return source[at++] === quote ? { kind: "literal", value } : undefined;
  };

  const args = (depth: number): { readonly [name: string]: Expression } | undefined => {
    const found: Record<string, Expression> = {};
    if (eat(")")) return found;
    for (;;) {
      match(SPACE);
      const key = match(NAME);
      if (key === undefined || !eat(":")) return undefined;
      const value = expression(depth + 1);
      if (!value) return undefined;
      Object.defineProperty(found, key, { value, enumerable: true, writable: true, configurable: true });
      if (eat(")")) return found;
      if (!eat(",")) return undefined;
    }
  };

  const expression = (depth: number): Expression | undefined => {
    if (depth > MAX_NESTING) return undefined;
    if (eat("${")) {
      const inner = expression(depth + 1);
      return inner && eat("}") ? inner : undefined;
    }
    if (source[at] === "'" || source[at] === '"') return quoted();
    const number = match(NUMBER);
    if (number !== undefined) return { kind: "literal", value: Number(number) };
    const start = at;
    const name = match(NAME);
    if (name !== undefined && source[at] === "(") {
      at++;
      const given = args(depth);
      return given && { kind: "call", name, args: given };
    }
    at = start;
    const path = match(PATH);
    if (path === undefined) return undefined;
    if (path === "true" || path === "false") return { kind: "literal", value: path === "true" };
    return path === "null" ? { kind: "literal", value: null } : { kind: "path", path };
  };

  while (at < source.length) {
    if (source.startsWith("\\${", at)) {
      text += "${";
      at += 3;
    } else if (source.startsWith("${", at)) {
      flush();
      const parsed = expression(0);
      if (!parsed) return undefined;
      out.push(parsed);
    } else text += source[at++];
  }
  flush();
  return out;
}

/** A2UI's conversion to text: absent is empty, objects become JSON. */
export function toText(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

const finite = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
type Args = { readonly [name: string]: unknown };

export function formatDecimal(args: Args, { locale }: TextFormat, currency?: string): string | undefined {
  const value = finite(args["value"]);
  if (value === undefined) return undefined;
  const decimals = finite(args["decimals"]);
  try {
    return new Intl.NumberFormat(locale, {
      ...(currency === undefined ? {} : { style: "currency" as const, currency }),
      ...(decimals === undefined ? {} : { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
      useGrouping: args["grouping"] !== false,
    }).format(value);
  } catch {
    return undefined; // not a currency code, or an impossible number of decimals
  }
}

export function plural(args: Args, { locale }: TextFormat): unknown {
  const value = finite(args["value"]);
  if (value === undefined) return args["other"];
  const exact = value === 0 ? args["zero"] : value === 1 ? args["one"] : value === 2 ? args["two"] : undefined;
  return exact ?? args[new Intl.PluralRules(locale).select(value)] ?? args["other"];
}

const DATE_TOKEN = /'((?:[^']|'')*)'|y+|M+|d+|E+|h+|H+|m+|s+|a+/g;
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;

/** Formats an ISO date or a millisecond timestamp with a Unicode TR35 pattern (the tokens A2UI lists). */
export function formatDate(value: unknown, pattern: string, { locale, timeZone }: TextFormat): string | undefined {
  const iso = typeof value === "string" ? ISO.exec(value) : null;
  if (typeof value !== "number" && !iso) return undefined;
  // "2026-01-16" is a day, not an instant: shifting it to the reader's zone could show the 15th.
  const asWritten = iso !== null && iso[2] === undefined;
  const date = new Date(asWritten && iso[1] ? `${iso[0]}Z` : (value as string | number));
  if (Number.isNaN(date.getTime())) return undefined;
  const zone = asWritten ? "UTC" : timeZone;
  const part = (type: string, options: Intl.DateTimeFormatOptions, width = 0): string =>
    (new Intl.DateTimeFormat(locale, { ...options, ...(zone ? { timeZone: zone } : {}) }).formatToParts(date).find((p) => p.type === type)?.value ?? "").replace(width > 0 ? /^0(?=.)/ : /$^/, "").padStart(width, "0");
  try {
    return pattern.replace(DATE_TOKEN, (token: string, literal: string | undefined) => {
      if (literal !== undefined) return literal === "" ? "'" : literal.replace(/''/g, "'");
      const n = token.length;
      switch (token[0]) {
        case "y":
          return part("year", { year: n === 2 ? "2-digit" : "numeric" });
        case "M":
          return n <= 2 ? part("month", { month: "numeric" }, n) : part("month", { month: n === 3 ? "short" : "long", day: "numeric" });
        case "d":
          return part("day", { day: "numeric" }, n);
        case "E":
          return part("weekday", { weekday: n <= 3 ? "short" : "long" });
        case "h":
          return part("hour", { hour: "numeric", hourCycle: "h12" }, n);
        case "H":
          return part("hour", { hour: "numeric", hourCycle: "h23" }, n);
        case "m":
          return part("minute", { hour: "numeric", minute: "numeric", hourCycle: "h23" }, n);
        case "s":
          return part("second", { minute: "numeric", second: "numeric" }, n);
        default:
          return part("dayPeriod", { hour: "numeric", hourCycle: "h12" });
      }
    });
  } catch {
    return undefined; // an unknown time zone or locale
  }
}
