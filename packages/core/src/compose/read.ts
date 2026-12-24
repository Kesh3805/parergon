/**
 * One call from a tool result to an answer: open what is nested, describe it, and say what stood in the way.
 * `tidy` and `describeData` do the work, and this keeps the data and the paths in step.
 */
import { formatPointer, parsePointer } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import type { JsonValue, Part } from "../protocol/types.js";
import type { DataDescriptor } from "./types.js";
import { describeData, toolDescriptors, type FixProblem, type Fixes, type Reason, type ToolDescriptions } from "./describe.js";
import { tidy, type ColumnNames, type Source, type TidyIssue } from "./tidy.js";

/** Something a developer should know: a fix that is needed or did not fit, or a value that could not be opened. */
export type Problem = FixProblem | TidyIssue;

export interface ReadResult {
  /** What to draw from. The same object as the result when nothing had to be opened. */
  readonly data: JsonValue;
  readonly descriptors: readonly DataDescriptor[];
  /** Why rows are a table where a chart might be expected. */
  readonly reasons: readonly Reason[];
  /** Where a value in `data` was in the result. */
  readonly sourceOf: (path: string) => Source | undefined;
}

export interface ReadOptions {
  /** Corrections, with paths into `data`: "/jobs/edges/*\/node.title". */
  readonly fixes?: Fixes;
  /** Names for the cells of lists that come with none. */
  readonly columns?: ColumnNames;
  readonly onProblem?: (problem: Problem) => void;
}

export function readResult(result: unknown, { fixes = {}, columns, onProblem }: ReadOptions = {}): ReadResult {
  const { data, sourceOf, issues } = tidy(result, columns);
  for (const issue of issues) onProblem?.(issue);
  const reasons: Reason[] = [];
  const descriptors = describeData(data, fixes, onProblem, (reason) => reasons.push(reason));
  return { data: data as JsonValue, descriptors, reasons, sourceOf };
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
export function readTools<M extends Message>(message: M, tools: ToolDescriptions, onProblem?: (problem: Problem, toolName: string) => void): { readonly message: M; readonly descriptors: readonly DataDescriptor[]; readonly sourceOf: (path: string) => Source | undefined } {
  let data: unknown = message.data;
  const sources = new Map<string, (path: string) => Source | undefined>();
  for (const part of message.parts ?? []) {
    if (part.type !== "tool" || part.dataPath === undefined || sources.has(part.dataPath)) continue;
    if (!Object.hasOwn(tools, part.toolName) || Array.isArray(tools[part.toolName])) continue;
    const at = parsePointer(part.dataPath);
    const output = resolvePointer(message.data, part.dataPath);
    if (!at.ok || output.state !== "present") continue;
    const read = tidy(output.value);
    for (const issue of read.issues) onProblem?.(issue, part.toolName);
    sources.set(part.dataPath, read.sourceOf);
    if (read.data !== output.value) data = put(data, at.tokens, read.data);
  }
  const read = data === message.data ? message : { ...message, data: data as JsonValue };
  return {
    message: read,
    descriptors: toolDescriptors(read, tools, onProblem),
    sourceOf: (path) => {
      const to = parsePointer(path);
      if (!to.ok) return undefined;
      for (let n = to.tokens.length; n >= 0; n--) {
        const at = formatPointer(to.tokens.slice(0, n));
        const source = sources.get(at)?.(formatPointer(to.tokens.slice(n)));
        if (source) return { ...source, path: at + source.path };
      }
      const { state } = resolvePointer(data, path);
      return state === "present" || state === "null" ? { path, from: "value" } : undefined;
    },
  };
}
