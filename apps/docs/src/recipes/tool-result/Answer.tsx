import { ParergonMessage, ParergonProvider, type JsonValue } from "@parergon/react";
import { describeData } from "@parergon/react/describe";
import "@parergon/react/styles.css";
import { useMemo } from "react";

/** `text` is what the model wrote. `result` is what your tool returned, as plain JSON. */
export function Answer({ text, result }: { readonly text: string; readonly result: JsonValue }) {
  // Described once for each result, not on every word that streams in.
  const descriptors = useMemo(() => describeData(result, {}, (problem) => console.warn(problem.path, problem.reason)), [result]);
  return (
    <ParergonProvider onDiagnostic={(d) => console.warn(d.code, d.message)}>
      <ParergonMessage message={text} data={result} descriptors={descriptors} />
    </ParergonProvider>
  );
}
