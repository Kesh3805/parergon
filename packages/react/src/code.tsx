import { useEffect, useRef, useState, type ReactNode } from "react";

/** Code with a header: what it is, and a copy button. Shared by CodeBlock and fenced Markdown code. */
export function CodeFrame({ title, language, labelId, children }: { readonly title?: string | undefined; readonly language?: string | undefined; readonly labelId?: string | undefined; readonly children: ReactNode }) {
  const pre = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState<"yes" | "no" | undefined>();
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(undefined), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pre.current?.textContent ?? "");
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };
  return (
    <figure className="prg-codeblock">
      <figcaption className="prg-code-head">
        <span id={labelId}>{title ?? language ?? "Code"}</span>
        <button type="button" className="prg-code-copy" onClick={copy} data-copied={copied}>
          <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Copy failed" : "Copy"}</span>
        </button>
      </figcaption>
      <pre ref={pre} className="prg-code" tabIndex={0} aria-labelledby={labelId} data-language={language}>
        {children}
      </pre>
    </figure>
  );
}
