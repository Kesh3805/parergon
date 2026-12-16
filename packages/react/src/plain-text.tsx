import { displayableText } from "@parergon/core";

/**
 * Readable, unparsed text: used while Markdown loads and as the universal fallback. It is set in the
 * same paragraphs Markdown will use, so the page does not move under the reader when that arrives.
 */
export function PlainText({ text, streaming }: { readonly text: string; readonly streaming: boolean }) {
  const paragraphs = displayableText(text, streaming).split(/\n[^\S\n]*\n\s*/).filter((p) => p.trim() !== "");
  return (
    <div className="prg-markdown prg-plain">
      {paragraphs.map((p, i) => (
        <p key={i}>{p.trimEnd()}</p>
      ))}
    </div>
  );
}
