import { ParergonMessage, ParergonProvider, type JsonValue } from "@parergon/react";
import { readResult } from "@parergon/react/describe";
import "@parergon/react/styles.css";
import { useMemo } from "react";

/** `text` is what the model wrote. `result` is what your tool returned, as plain JSON. */
export function Answer({ text, result }: { readonly text: string; readonly result: JsonValue }) {
  // Read once for each result, not on every word that streams in.
  const { data, descriptors } = useMemo(() => readResult(result, { onProblem: (p) => console.warn(p.path, p.reason) }), [result]);
  return (
    <ParergonProvider onDiagnostic={(d) => console.warn(d.code, d.message)}>
      <ParergonMessage message={text} data={data} descriptors={descriptors} />
    </ParergonProvider>
  );
}
