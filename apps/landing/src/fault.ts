/** Says what is wrong with text that is not JSON, and where. Browsers word this differently, and some give no place at all. */
export interface Fault {
  readonly at: number;
  readonly to: number;
  readonly why: string;
}

const TOKEN = /\s+|\/[/*]|"(?:[^"\\\n]|\\.)*"|-?\d[\w.+-]*|[\p{L}_$][\p{L}\w$-]*|[^]/gu;
const NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;
const BAD_TEXT = /[\0-\x1f]|\\(?:[^"\\/bfnrtu]|u(?![\da-fA-F]{4}))/;
const CLOSES: Readonly<Record<string, string>> = { "{": "}", "[": "]" };

/** The first thing wrong, found by reading as JSON.parse does. Nothing is wrong with text it takes, but for a number that would become Infinity. */
export function faultIn(text: string): Fault | undefined {
  const start = text.trimStart();
  const from = text.length - start.length;
  const head = start.split("\n", 1)[0]!.trimEnd();
  const whole = (why: string): Fault => ({ at: from, to: from + Math.min(head.length, 40), why });
  if (start.startsWith("<")) return whole("This looks like HTML, not JSON. An API often answers with a page like this when a request fails.");
  if (/^[^{["'\s][^{["':]*[,;\t]/.test(head) && start.trimEnd().includes("\n")) return whole("This looks like CSV. As JSON it is a list with one object for each row.");

  const open: { token: string; at: number }[] = [];
  let want: "value" | "name" | "colon" | "next" = "value";
  let comma: number | undefined;
  let fresh = false;
  for (const m of text.matchAll(TOKEN)) {
    const [token] = m;
    const at = m.index;
    const say = (why: string): Fault => ({ at, to: at + token.length, why });
    if (/^\s/.test(token)) continue;
    if (token === "//" || token === "/*") return say("JSON has no comments. Take this one out.");
    if (token === "'" || token === "`") return say("Text and names need double quotes.");
    if (/^[“”‘’]/.test(token)) return say("These are curly quotes. JSON needs straight ones.");
    if (token === '"') return say("This quote is never closed.");
    if (token[0] === '"' && BAD_TEXT.test(token)) return say("This text holds a character JSON cannot take as it is. Write \\t for a tab and \\\\ for a backslash.");
    const shut = token === "}" || token === "]";
    const inside = open.at(-1);

    if (want === "colon") {
      if (token !== ":") return say("A colon is missing before this.");
      want = "value";
      comma = undefined;
      fresh = false;
      continue;
    }
    if (want === "next") {
      if (!inside) return say(shut ? `There is one ${token} too many.` : "JSON holds one value, and this starts another. Put them in a list, with [ and ] around it.");
      if (token === ",") {
        want = inside.token === "{" ? "name" : "value";
        comma = at;
        fresh = false;
        continue;
      }
      if (!shut) return say(token === ":" ? "There is no name for this colon." : "A comma is missing before this.");
    }
    if (shut) {
      if (!inside) return say("A value is missing here.");
      if (token !== CLOSES[inside.token]) return say(`A ${inside.token} was opened before this, so ${CLOSES[inside.token]} has to come first.`);
      if (want !== "next" && comma !== undefined) return { at: comma, to: comma + 1, why: `Take out the comma before ${token}.` };
      if (want !== "next" && !fresh) return say("A value is missing here.");
      open.pop();
      want = "next";
      continue;
    }
    if (want === "name") {
      if (token[0] !== '"') return say(/^[\p{L}\d_$]/u.test(token) ? `Names need double quotes: "${token.slice(0, 40)}".` : "A name in double quotes is missing here.");
      want = "colon";
      continue;
    }
    if (token === "{" || token === "[") {
      open.push({ token, at });
      want = token === "{" ? "name" : "value";
      comma = undefined;
      fresh = true;
      continue;
    }
    if (/^(undefined|NaN|Infinity)$/.test(token)) return say(`JSON has no ${token}. Use null.`);
    if (/^-?\d/.test(token) ? !NUMBER.test(token) : token[0] !== '"' && !/^(true|false|null)$/.test(token)) return say(/^[\p{L}\d_$-]/u.test(token) ? `If this is text, it needs double quotes: "${token.slice(0, 40)}".` : "A value is missing here.");
    if (/^-?\d/.test(token) && !Number.isFinite(Number(token))) return say("This number is too large for JavaScript to hold.");
    want = "next";
  }
  const last = open.at(-1);
  return last && { at: last.at, to: last.at + 1, why: `This ${last.token} is never closed.` };
}
