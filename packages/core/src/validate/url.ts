/**
 * URL policy for declared URL props (threat model T2, T8; external review R4).
 * Validation happens at the usage boundary; free-form prose is never scanned.
 */
import { DEFAULT_URL_PROTOCOLS, type Limits, type UrlPolicy } from "../protocol/limits.js";

interface ParsedUrl {
  readonly protocol: string;
  readonly origin: string;
}
type UrlConstructor = new (input: string) => ParsedUrl;

const URLCtor = (globalThis as unknown as { URL?: UrlConstructor }).URL;

// Browsers strip leading/trailing C0 controls and spaces, and remove tab/newline anywhere.
// We strip every control and whitespace character before deciding the scheme.
const STRIP = /[\u0000-\u0020\u007F-\u00A0\u1680\u2000-\u200F\u2028\u2029\u202F\u205F\u3000\uFEFF]/g;
const SCHEME = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;

export type UrlCheck = { readonly ok: true } | { readonly ok: false; readonly reason: string };

export function checkUrl(raw: string, policy: UrlPolicy | undefined, limits: Limits): UrlCheck {
  if (raw.length > limits.maxUrlLength) return { ok: false, reason: "URL too long" };
  const cleaned = raw.replace(STRIP, "");
  if (cleaned.length === 0) return { ok: false, reason: "empty URL" };

  const scheme = SCHEME.exec(cleaned);
  if (!scheme) {
    if (/^[\\/]{2}/.test(cleaned)) return { ok: false, reason: "protocol-relative URLs are not allowed" };
    return policy?.allowRelative ? { ok: true } : { ok: false, reason: "relative URLs are not allowed" };
  }

  const protocol = scheme[1]!.toLowerCase() + ":";
  const allowed = policy?.protocols ?? DEFAULT_URL_PROTOCOLS;
  if (!allowed.includes(protocol)) return { ok: false, reason: `protocol ${protocol} is not allowed` };

  // "https:page" is relative to the page it is on, whatever it looks like.
  if (/^https?:$/.test(protocol) && !/^[^:]+:\/\//.test(cleaned)) return { ok: false, reason: "malformed URL" };

  if (!URLCtor) return { ok: false, reason: "URL parser unavailable" };
  let parsed: ParsedUrl;
  try {
    parsed = new URLCtor(cleaned);
  } catch {
    return { ok: false, reason: "malformed URL" };
  }
  if (parsed.protocol !== protocol) return { ok: false, reason: "ambiguous URL scheme" };

  if ((protocol === "http:" || protocol === "https:") && policy?.origins) {
    if (!policy.origins.includes(parsed.origin)) return { ok: false, reason: "origin is not allowed" };
  }
  return { ok: true };
}
