/**
 * Decides which dollar signs are maths. remark-math pairs any two, so "$960 against $560" would
 * become a formula. The rule here is Pandoc's: an opening $ touches the text after it, a closing $
 * touches the text before it and is not followed by a digit. Dollars that fail it are escaped.
 * Code, links and $$ blocks are left alone.
 */
const SKIP = /^(?:(`{3,}|~{3,})[\s\S]*?(?:\n\s*\1|$)|(`+)(?!`)[\s\S]*?[^`]\2(?!`)|https?:\/\/[^\s)>]+|\\[\s\S])/;

export function readDollars(text: string): { readonly text: string; readonly math: boolean } {
  if (!text.includes("$")) return { text, math: false };
  let out = "";
  let math = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (c === "`" || c === "~" || c === "\\" || c === "h") {
      const skipped = SKIP.exec(text.slice(i))?.[0] || c;
      out += skipped;
      i += skipped.length;
      continue;
    }
    if (c !== "$") {
      out += c;
      i += 1;
      continue;
    }
    if (text[i + 1] === "$") {
      const end = text.indexOf("$$", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      if (end >= 0) math = true;
      out += text.slice(i, stop);
      i = stop;
      continue;
    }
    let end = i + 1;
    while (end < text.length && text[end] !== "$") end += text[end] === "\\" ? 2 : 1;
    const pair = end < text.length && end > i + 1 && /\S/.test(text[i + 1]!) && /\S/.test(text[end - 1]!) && !/[\d$]/.test(text[end + 1] ?? "");
    if (pair) {
      math = true;
      out += text.slice(i, end + 1);
      i = end + 1;
    } else {
      out += "\\$";
      i += 1;
    }
  }
  return { text: out, math };
}
