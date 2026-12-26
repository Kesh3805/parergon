import type { ToolCallMessagePartProps } from "@assistant-ui/react";
import { ParergonMessage } from "@parergon/react";
import { readResult } from "@parergon/react/describe";
import { useMemo } from "react";

const isData = (result: unknown) => typeof result === "object" && result !== null && Object.keys(result).length > 0;

/** One tool call: Parergon draws the result if it is data, and words stand in if it is not. */
export function ToolResult({ toolName, result, isError, status }: ToolCallMessagePartProps) {
  const read = useMemo(() => (result === undefined || isError ? undefined : readResult(result)), [result, isError]);
  if (isError) return <p className="note">{toolName} failed: {String(result)}</p>;
  if (!read) return <p className="note">{status.type === "running" ? `Running ${toolName}…` : `${toolName} did not finish.`}</p>;
  if (!isData(result)) return <p className="note">{typeof result === "string" ? result : `${toolName} returned nothing to draw.`}</p>;
  return <ParergonMessage message="" data={read.data} descriptors={read.descriptors} />;
}
