/** Where a composed surface stands among the words of its answer. Shared by every renderer. */
import type { Message, Part, Surface } from "../protocol/types.js";
import type { DataDescriptor } from "./types.js";

/** A line that ends a paragraph with no blank line before it, as it opens a list, a quote, a table, code, a formula or a heading. */
const OPENS = /^ {0,3}(?:(?:[-*+]|1[.)])\s+\S|[>|]|<[a-z/!]|#{1,6}(?:\s|$)|```|~~~|\$\$|\\\[)/i;
/** What more is not a paragraph when nothing is written yet: any other number, a mark alone, code by its indent, and a link's address. */
const STARTS = /^(?: {4}|\t| {0,3}(?:(?:\d+[.)]|[-*+])(?:\s|$)|\[[^\]^][^\]]*\]:))/;
const HEADING = /^ {0,3}(?:#{1,6}(?:\s|$)|([-*_])[ \t]*(?:\1[ \t]*){2,}$)/;
const UNDERLINE = /^ {0,3}(?:=+|-+)$/;
/** The last line while words are still coming, when the next letter could make it any of these. */
const UNSETTLED = /^ {0,3}(?:[-*+_=`~|<#>$\\ ]+|\d+[.)]?)$/;
const DEFINITION = /^ {0,3}\[[^\]^][^\]]*\]:.*$/gm;

/** `waiting`: there is no sentence yet, and one may still come. */
function split(text: string, streaming: boolean): readonly [lead: string, rest: string, waiting?: boolean] {
  const lines = text.split("\n").map((l) => l.trimEnd());
  let said = "";
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    const next = lines[i + 1] ?? "";
    if (!line && !said) continue;
    if (!line) break;
    const last = streaming && i === lines.length - 1;
    if (!said && HEADING.test(line)) continue;
    // A header row is known by the line under it.
    const table = line.includes("|") && /^[\s:-]*\|[\s|:-]*$/.test(next) && next.includes("-");
    if (last && UNSETTLED.test(line)) break;
    if (said && UNDERLINE.test(line)) {
      // It was a title. One that reads as a sentence is one.
      if (/[.!?:…][*_)"'”’]*$/.test(said)) {
        i++;
        break;
      }
      said = "";
      continue;
    }
    if (table || OPENS.test(line) || (said ? HEADING : STARTS).test(line)) {
      if (said) break;
      return ["", text];
    }
    said = line;
    // A formula that opens inside a sentence is part of it, as far as it goes.
    for (let open = line.split("$$").length % 2 === 0; open && i < lines.length - 1; ) open = (lines[++i]!.split("$$").length % 2 === 0) !== open;
  }
  if (!said) return ["", text, streaming];
  const raw = text.split("\n");
  const rest = raw.slice(i).join("\n").replace(/^(?:[ \t\r]*\n)+/, "").trimEnd();
  if (!rest) return [text, ""];
  const links = rest.match(DEFINITION);
  return [raw.slice(0, i).join("\n").trimEnd() + (links ? `\n\n${links.join("\n")}` : ""), rest];
}

/**
 * The first paragraph, with any headings above it, and what comes after: no list, table, code or formula is cut in
 * two. A link's address goes with both, as either may use it. While `streaming`, a last line that could still turn
 * out to be one of those is not yet in the lead, so what is in it stays there. Only what the line under it makes a
 * title, or the head of a table, can leave.
 */
export const leadOf = (text: string, streaming = false): readonly [lead: string, rest: string] => split(text, streaming).slice(0, 2) as [string, string];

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
  const streaming = message.status === "streaming";
  const hold = () => {
    added = 2;
    parts.splice(at++, 0, { type: "text", id: `${surface.id}~`, text: "" });
  };
  if (descriptors.some((d) => d.role !== "evidence")) {
    const after = parts.reduce((last, p, i) => (p.type === "tool" ? i + 1 : last), 0);
    const words = parts.findIndex((p, i) => i >= after && p.type === "text" && p.text.trim() !== "");
    const first = parts[words];
    if (first?.type === "text") {
      const [lead, rest, waiting] = split(first.text, streaming && words === parts.length - 1);
      at = words + +(lead !== "");
      if (lead && rest) {
        added = 2;
        parts.splice(words, 1, { ...first, text: lead }, { ...first, id: `${first.id}~`, text: rest });
      } else if (waiting) hold();
    } else {
      at = after;
      if (streaming) hold();
    }
  }
  parts.splice(at, 0, part);
  // A refused part's place is counted among the others, which may have moved down.
  return { ...message, parts, ...(message.refused ? { refused: message.refused.map((r) => ({ ...r, at: r.at < at ? r.at : r.at + added })) } : {}) };
}
