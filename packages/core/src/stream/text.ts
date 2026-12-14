/**
 * Text integrity helpers (invariant S9).
 */

/** Withholds a trailing lone high surrogate while streaming so it is never rendered as U+FFFD. */
export function displayableText(text: string, streaming: boolean): string {
  if (!streaming || text.length === 0) return text;
  const last = text.charCodeAt(text.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? text.slice(0, -1) : text;
}

interface StreamingDecoder {
  decode(input?: Uint8Array, options?: { stream?: boolean }): string;
}
type DecoderConstructor = new (label?: string, options?: { fatal?: boolean }) => StreamingDecoder;

/**
 * Decodes UTF-8 bytes split at arbitrary boundaries. Malformed bytes become U+FFFD; never throws.
 */
export interface Utf8Accumulator {
  push(chunk: Uint8Array): string;
  flush(): string;
}

export function createUtf8Accumulator(): Utf8Accumulator {
  const Decoder = (globalThis as unknown as { TextDecoder?: DecoderConstructor }).TextDecoder;
  if (!Decoder) throw new Error("TextDecoder is not available in this environment");
  const decoder = new Decoder("utf-8", { fatal: false });
  return {
    push: (chunk) => decoder.decode(chunk, { stream: true }),
    flush: () => decoder.decode(),
  };
}
