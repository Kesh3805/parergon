import { ParergonMessage, type JsonValue } from "@parergon/react";
import { readResult } from "@parergon/react/describe";
import "@parergon/react/styles.css";
import { useMemo, type ReactNode } from "react";

/**
 * One tool's result, in the place where your chat shows it now. `fallback` stands there when there is nothing to
 * draw, such as a line of text. Put a `ParergonProvider` around the chat, for its theme and brand.
 */
export function ToolResult({ result, fallback = null }: { readonly result: unknown; readonly fallback?: ReactNode }) {
  // Read once for each result, not on every word that streams in.
  const { data, descriptors } = useMemo(() => readResult(result as JsonValue, { onProblem: (p) => console.warn(p.path, p.reason) }), [result]);
  return descriptors.length ? <ParergonMessage message="" data={data} descriptors={descriptors} /> : fallback;
}
