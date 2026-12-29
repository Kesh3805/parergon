/**
 * Formulas written as `\(x\)` and `\[x\]`, as most models write them. Markdown reads those as escaped brackets, and the
 * formula is lost. They become `$x$` and a `$$` block. Code is left alone, and so are brackets round plain words, which
 * are what the escape is for: "\[optional\]".
 */
const SKIP = /(?:(?<=(?:^|\n)[ \t>]{0,12}(?:(?:[-*+]|\d{1,9}[.)])[ \t]{1,4})?)(`{3,}|~{3,})[\s\S]*?(?:\n[ \t>]*\1|$)|(`+)(?!`)(?:[^\n]|\n(?!\s*\n))*?[^`]\2(?!`)|\\[^([])/y;
const WORDS = /^[\p{L}\s,.'’-]{3,}$/u;

export function readBackslashes(source: string): string {
  if (!source.includes("\\(") && !source.includes("\\[")) return source;
  let out = "";
  let i = 0;
  // A bracket never closed is looked for once, or an answer full of them would be searched to its end for each.
  const none = new Set<string>();
  while (i < source.length) {
    const c = source[i]!;
    if (c === "`" || c === "~" || c === "\\") {
      SKIP.lastIndex = i;
      const skipped = SKIP.exec(source)?.[0];
      if (skipped) {
        out += skipped;
        i += skipped.length;
        continue;
      }
    }
    if (c === "\\") {
      const display = source[i + 1] === "[";
      const closer = display ? "\\]" : "\\)";
      const end = none.has(closer) ? -1 : source.indexOf(closer, i + 2);
      if (end < 0) none.add(closer);
      const body = end < 0 ? "" : source.slice(i + 2, end).trim();
      const inside = display ? !/\n\s*\n\s*\n/.test(body) : !/\n\s*\n/.test(body);
      if (body !== "" && inside && !WORDS.test(body) && !body.includes("$") && (display || !/\d/.test(source[end + 2] ?? ""))) {
        out += display ? block(out, body, source.slice(end + 2)) : `$${body.replace(/\s*\n[\s>]*/g, " ")}$`;
        i = end + 2;
        // What follows a block starts its own line, under the same item or quote.
        if (display) while (source[i] === " ") i += 1;
        continue;
      }
      out += source.slice(i, i + 2);
      i += 2;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

/** The formula on lines of its own, as deep as the line it was found on. */
function block(before: string, body: string, after: string): string {
  const start = before.slice(before.lastIndexOf("\n") + 1);
  const [lead = ""] = /^[ \t>]*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+)*/.exec(start) ?? [];
  const under = lead.replace(/[^\s>]/g, " ");
  const lines = body.split("\n").map((l) => l.replace(/^[ \t>]+/, "")).filter((l) => l !== "");
  const own = start.trim() === "";
  return `${own ? "" : `\n${under}`}$$\n${under}${lines.join(`\n${under}`)}\n${under}$$${/^[ \t]*(?:\n|$)/.test(after) ? "" : `\n${under}`}`;
}
