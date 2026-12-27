import type { ToolCallMessagePartProps } from "@assistant-ui/react";
import { ToolAnswer } from "@parergon/react/tool-answer";

/** One tool call: Parergon draws the result if it is data, and words stand in if it is not. */
export function ToolResult({ toolName, result, isError, status }: ToolCallMessagePartProps) {
  if (isError) return <p className="note">{toolName} failed: {String(result)}</p>;
  if (result === undefined) return <p className="note">{status.type === "running" ? `Running ${toolName}…` : `${toolName} did not finish.`}</p>;
  return <ToolAnswer result={result} fallback={<p className="note">{typeof result === "string" ? result : `${toolName} returned nothing to draw.`}</p>} />;
}
