import { createContext } from "react";
import type { Message } from "@parergon/core";

/** All the pieces of Markdown in the answer round this one, where a link in one may lead to a heading in another. */
export const WithinContext = createContext<readonly string[] | undefined>(undefined);

/** Only where there may be such a link, or every piece would be drawn again with each word of the last. */
export function piecesOf(parts: Message["parts"]): readonly string[] | undefined {
  const texts = parts.flatMap((p) => (p.type === "text" && !p.plain ? [p.text] : []));
  return texts.length > 1 && texts.some((t) => /[(:="']\s*<?#\S/.test(t)) ? texts : undefined;
}
