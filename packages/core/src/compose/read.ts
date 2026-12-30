/**
 * One call from a tool result to an answer: open what is nested, describe it, and say what stood in the way.
 * `tidy` and `describeData` do the work, and this keeps the data and the paths in step.
 */
import { parsePointer } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import type { JsonValue, Part } from "../protocol/types.js";
import type { DataDescriptor } from "./types.js";
import { describeData, named, toolDescriptors, WHOLE, type FixProblem, type Fixes, type Reason, type ToolDescriptions } from "./describe.js";
import { mcpOutput } from "./mcp.js";
import { tidy, type ColumnNames, type TidyIssue } from "./tidy.js";

/** Something a developer should know: a fix that is needed or did not fit, or a value that could not be opened. */
export type Problem = FixProblem | TidyIssue;

/** Plain data all through, so a server component can hand it to a client one. `tidy(result, columns).sourceOf(path)` says where a value was. */
export interface ReadResult {
  /** What to draw from. The same object as the result when nothing had to be opened. Of a result of the Model Context Protocol, the data or the words in it. One value on its own, as "Done", is under `result`. */
  readonly data: JsonValue;
  readonly descriptors: readonly DataDescriptor[];
  /** Why rows are a table where a chart might be expected. */
  readonly reasons: readonly Reason[];
}

export interface ReadOptions {
  /** Corrections, with paths into `data`: "/jobs/edges/*\/node.title". */
  readonly fixes?: Fixes;
  /** Names for the cells of lists that come with none. */
  readonly columns?: ColumnNames;
  readonly onProblem?: (problem: Problem) => void;
}

export function readResult(result: unknown, { fixes = {}, columns, onProblem }: ReadOptions = {}): ReadResult {
  const sent = mcpOutput(result);
  // A picture or a file is the app's to show. Its bytes are not a table.
  if (sent?.more) onProblem?.({ path: "/content", reason: "not-shown" });
  if (sent && sent.data === undefined && sent.text === undefined) return { data: result as JsonValue, descriptors: [], reasons: [] };
  const { data, issues } = tidy(sent ? (sent.data ?? sent.text) : result, columns);
  for (const issue of issues) onProblem?.(issue);
  const reasons: Reason[] = [];
  const problems: FixProblem[] = [];
  const descriptors = describeData(data, fixes, (p) => problems.push(p), (reason) => reasons.push(reason));
  const whole = descriptors.length ? undefined : named(data, fixes);
  // All of it is shown after all.
  for (const p of problems) if (!whole || p.reason !== "not-shown") onProblem?.(p);
  if (!whole && !descriptors.length && data !== undefined && !problems.length && !Object.keys(fixes).length) onProblem?.({ path: "", reason: "not-shown" });
  if (whole) return { data: whole, descriptors: [WHOLE], reasons };
  return { data: data as JsonValue, descriptors, reasons };
}

interface Message {
  readonly parts?: readonly Part[];
  readonly data?: JsonValue;
}

/** `whole` with one place changed. What is not on the way to it is the same object as before. */
function put(whole: unknown, tokens: readonly string[], value: unknown): unknown {
  const [first, ...rest] = tokens;
  if (first === undefined) return value;
  if (Array.isArray(whole)) return whole.map((v, i) => (String(i) === first ? put(v, rest, value) : v));
  return Object.fromEntries(Object.entries(whole as object).map(([k, v]) => [k, k === first ? put(v, rest, value) : v]));
}

/**
 * The same for the results of the tools in a message: give both `message` and `descriptors` to the renderer.
 * A tool whose descriptors are written by hand keeps its result as it came, since they point into it.
 */
export function readTools<M extends Message>(message: M, tools: ToolDescriptions, onProblem?: (problem: Problem, toolName: string) => void): { readonly message: M; readonly descriptors: readonly DataDescriptor[] } {
  let data: unknown = message.data;
  const opened = new Set<string>();
  for (const part of message.parts ?? []) {
    if (part.type !== "tool" || part.dataPath === undefined || opened.has(part.dataPath)) continue;
    if (!Object.hasOwn(tools, part.toolName) || Array.isArray(tools[part.toolName])) continue;
    const at = parsePointer(part.dataPath);
    const output = resolvePointer(message.data, part.dataPath);
    if (!at.ok || output.state !== "present") continue;
    const sent = mcpOutput(output.value);
    if (sent?.more) onProblem?.({ path: `${part.dataPath}/content`, reason: "not-shown" }, part.toolName);
    const read = tidy(sent ? (sent.data ?? sent.text ?? null) : output.value);
    for (const issue of read.issues) onProblem?.(issue, part.toolName);
    opened.add(part.dataPath);
    const said = tools[part.toolName];
    const now = named(read.data, said === "auto" ? {} : (said as Fixes)) ?? read.data;
    if (now !== output.value) data = put(data, at.tokens, now);
  }
  const read = data === message.data ? message : { ...message, data: data as JsonValue };
  return { message: read, descriptors: toolDescriptors(read, tools, onProblem) };
}
