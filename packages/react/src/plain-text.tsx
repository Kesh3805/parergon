import { displayableText } from "@parergon/core";

/** Readable, unparsed text: used while Markdown loads and as the universal fallback. */
export function PlainText({ text, streaming }: { readonly text: string; readonly streaming: boolean }) {
  return <div className="prg-plain">{displayableText(text, streaming)}</div>;
}
