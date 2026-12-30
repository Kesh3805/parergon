/** What a tool of the Model Context Protocol gave back, out of the envelope it came in. */
type Row = Readonly<Record<string, unknown>>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const FIELDS = new Set(["content", "structuredContent", "isError", "_meta"]);

export interface McpOutput {
  /** The data, when the tool sent some: its structured content, or JSON it sent as text. */
  readonly data?: unknown;
  /** The words it sent, when they are not data. */
  readonly text?: string;
  readonly failed: boolean;
  /** It sent something that is neither, such as a picture. */
  readonly more: boolean;
}

/** JSON that came as text. Any other text is words. */
export function jsonIn(text: string): object | undefined {
  if (!/^\s*[[{]/.test(text)) return undefined;
  try {
    return JSON.parse(text) as object;
  } catch {
    return undefined;
  }
}

/** Nothing when `result` is not such a result. It is known by having its fields and no others. */
export function mcpOutput(result: unknown): McpOutput | undefined {
  if (!isRow(result) || !Array.isArray(result["content"]) || !Object.keys(result).every((k) => FIELDS.has(k))) return undefined;
  const content = result["content"] as readonly unknown[];
  if (!content.every((c) => isRow(c) && typeof c["type"] === "string")) return undefined;
  const failed = result["isError"] === true;
  const texts = (content as readonly Row[]).flatMap((c) => (c["type"] === "text" && typeof c["text"] === "string" ? [c["text"]] : []));
  const more = texts.length < content.length;
  if (isRow(result["structuredContent"])) return { data: result["structuredContent"], failed, more };
  const read = texts.map(jsonIn);
  if (read.length === 1 && read[0]) return { data: read[0], failed, more };
  // Some servers send a list as one text for each of its rows.
  if (read.length > 1 && read.every(isRow)) return { data: read, failed, more };
  const text = texts.join("\n\n");
  return { ...(text.trim() ? { text } : {}), failed, more };
}
