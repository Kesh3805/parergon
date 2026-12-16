/**
 * What the same answer looks like as plain Markdown: the showcase's Markdown view. It writes out the
 * resolved values of each component, so the comparison keeps the facts and loses only the interface.
 */
import { compose, computeFrame, type Frame, type Message } from "@parergon/core";
import type { EngineStore } from "@parergon/react";
import type { Answer } from "./conversations";

type Row = Record<string, unknown>;
interface Column {
  readonly key: string;
  readonly label: string;
  readonly unit?: string;
}

const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

function value(v: unknown, unit?: string): string {
  if (v === undefined || v === null) return "n/a";
  if (typeof v !== "number") return String(v).replaceAll("|", "\\|");
  if (unit === "USD") return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: Number.isInteger(v) ? 0 : 2 });
  return `${v.toLocaleString("en-US")}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`;
}

const table = (caption: string, columns: readonly Column[], data: readonly Row[]) =>
  [`**${caption}**`, "", `| ${columns.map((c) => c.label).join(" | ")} |`, `| ${columns.map(() => "---").join(" | ")} |`, ...data.map((r) => `| ${columns.map((c) => (c.key === "year" ? String(r[c.key]) : value(r[c.key], c.unit))).join(" | ")} |`)].join("\n");

const label = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/^./, (c) => c.toUpperCase());
/** A whole record: its single values as a list, and each list in it as a table. */
const record = (r: Row): string[] => [
  Object.entries(r).filter(([, v]) => typeof v !== "object").map(([k, v]) => `- **${label(k)}:** ${value(v)}`).join("\n"),
  ...Object.entries(r).filter(([, v]) => rows(v).length > 0).map(([k, v]) => table(label(k), Object.keys(rows(v)[0]!).map((key) => ({ key, label: label(key) })), rows(v))),
];

function node(frame: Frame, id: string): string[] {
  const n = frame.nodes[id];
  if (!n) return [];
  const p = n.props;
  const str = (key: string) => (typeof p[key] === "string" ? p[key] : "");
  const list = (key: string) => (Array.isArray(p[key]) ? (p[key] as string[]) : []);
  const unit = str("unit");
  switch (n.type) {
    case "Statement": {
      const values = (p["values"] ?? {}) as Row;
      const units = (p["units"] ?? {}) as Record<string, string>;
      const one = (v: unknown) => (Array.isArray(v) && v.length === 1 ? Object.values(v[0] as Row)[0] : v);
      return [str("text").replace(/\{(\w+)\}/g, (_, key: string) => value(one(values[key]), units[key]))];
    }
    case "Total": {
      const parts = rows(p["parts"]);
      return [`**${str("label")}:** ${value(parts.reduce((n, r) => n + Number(r[str("value")] ?? 0), 0), unit)}`];
    }
    case "Verdict": {
      const ranked = rows(p["data"]).filter((r) => typeof r[str("by")] === "number").sort((a, b) => (Number(a[str("by")]) - Number(b[str("by")])) * (p["pick"] === "max" ? -1 : 1));
      const won = ranked.filter((r) => r[str("by")] === ranked[0]?.[str("by")]);
      return won.length ? [`**${str("label")}:** ${won.map((r) => value(r[str("name")])).join(", ")}, ${value(won[0]![str("by")], unit)}`] : [];
    }
    case "Kpi":
      return [`**${str("label")}:** ${value(p["value"], unit)}`];
    case "Table":
      return [table(str("caption"), rows(p["columns"]) as unknown as Column[], rows(p["rows"]))];
    case "LineChart":
    case "BarChart": {
      const labels = list("labels");
      return [table(str("title"), [{ key: str("x"), label: str("xLabel") || str("x") }, ...list("y").map((key, i) => ({ key, label: labels[i] ?? key, unit }))], rows(p["data"]))];
    }
    case "Tabs":
      return n.children.flatMap((child, i) => [`**${list("labels")[i]}**`, ...node(frame, child)]);
    case "CodeBlock":
      return [`\`\`\`${str("language")}\n${str("code")}\n\`\`\``];
    case "Heading":
      return [`### ${str("text")}`];
    case "Text":
      return [str("text")];
    case "Callout":
      return [`> **${str("title")}** ${str("text")}`];
    case "Citation":
      return [`- ${str("label")}, \`${str("source")}\``];
    case "Quiz":
      return [`**${str("question")}**`, list("options").map((o) => `- ${o}`).join("\n"), str("explanation")];
    case "Flight":
    case "Stay":
    case "Forecast":
    case "Design":
      return record(p["data"] as Row);
    case "Select":
    case "Slider":
      return []; // Markdown has no controls: the values below are those of the default setting.
    default:
      return n.children.flatMap((child) => node(frame, child));
  }
}

export function asMarkdown(store: EngineStore, message: Message, answer: Answer): string {
  const parts = message.parts.flatMap((part) => {
    if (part.type === "text") return [part.text];
    if (part.type !== "surface") return [];
    // Default settings, not the reader's: Markdown cannot show a control that changes them.
    const frame = computeFrame(message, part.surface, { registry: store.config.registry });
    return node(frame, frame.rootId);
  });
  // Only where the engine composes: an answer with its own surface has said it all already.
  if (answer.descriptors && message.status !== "streaming" && !message.parts.some((p) => p.type === "surface")) {
    const { surface } = compose({ messageId: message.id, data: message.data, descriptors: answer.descriptors, text: "prose" });
    if (surface) parts.push(...node(computeFrame(message, surface), surface.rootId));
  }
  return parts.join("\n\n");
}
