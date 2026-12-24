/** Where a composed surface stands among the words of its answer. Shared by every renderer. */
import type { Message, Part, Surface } from "../protocol/types.js";
import type { DataDescriptor } from "./types.js";

/** What opens a list, a table, code or a formula. An answer that starts with one has no sentence to lead with. */
const STRUCTURE = /^(?:[-*+>|]\s|\d+[.)]\s|\||```|~~~|\$\$)/;
const DEFINITION = /^ {0,3}\[[^\]^][^\]]*\]:.*$/gm;

/** The first paragraph, with any headings above it, and what comes after. A link's address goes with both, as either may use it. */
export function leadOf(text: string): readonly [lead: string, rest: string] {
  const from = /^\s*(?:#{1,6} .*\n+)*/.exec(text)![0].length;
  if (STRUCTURE.test(text.slice(from))) return ["", text];
  const end = text.slice(from).search(/\n[ \t]*\n/);
  if (end < 0) return [text, ""];
  const rest = text.slice(from + end).trim();
  const links = text.match(DEFINITION);
  return [text.slice(0, from + end) + (links ? `\n\n${links.join("\n")}` : ""), rest];
}

/**
 * The answer, then what shows it, then the rest: a surface follows the first paragraph written after the last tool
 * ran. Data that is only evidence follows all the words. While the words are still to come an empty part holds their
 * place, so that a renderer can keep room for them above the figures.
 */
export function placeSurface(message: Message, surface: Surface, descriptors: readonly DataDescriptor[]): Message {
  const part: Part = { type: "surface", id: surface.id, surface };
  const parts = [...message.parts];
  let at = parts.length;
  let added = 1;
  if (descriptors.some((d) => d.role !== "evidence")) {
    const after = parts.reduce((last, p, i) => (p.type === "tool" ? i + 1 : last), 0);
    const words = parts.findIndex((p, i) => i >= after && p.type === "text" && p.text.trim() !== "");
    const first = parts[words];
    if (first?.type === "text") {
      const [lead, rest] = leadOf(first.text);
      at = words + +(lead !== "");
      if (lead && rest) {
        added = 2;
        parts.splice(words, 1, { ...first, text: lead }, { ...first, id: `${first.id}~`, text: rest });
      }
    } else {
      at = after;
      if (message.status === "streaming") {
        added = 2;
        parts.splice(at++, 0, { type: "text", id: `${surface.id}~`, text: "" });
      }
    }
  }
  parts.splice(at, 0, part);
  // A refused part's place is counted among the others, which may have moved down.
  return { ...message, parts, ...(message.refused ? { refused: message.refused.map((r) => ({ ...r, at: r.at < at ? r.at : r.at + added })) } : {}) };
}
