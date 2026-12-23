/** Lays JSON out two spaces in, keeping whatever fits on one line. It moves spaces and nothing else, so a number too long for JavaScript stays as it was written. */
export function format(json: string, room: number): string {
  const tokens = json.match(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g) ?? [];
  // How wide everything before each token is on one line, and where each bracket closes.
  const wide = [0];
  const closes: number[] = [];
  const open: number[] = [];
  tokens.forEach((t, i) => {
    wide.push(wide[i]! + t.length + (t === "," || t === ":" ? 1 : 0));
    if (t === "{" || t === "[") open.push(i);
    else if (t === "}" || t === "]") closes[open.pop()!] = i;
  });
  const out: string[] = [];
  let depth = 0;
  let at = 0;
  const put = (t: string) => {
    out.push(t);
    at += t.length;
  };
  const line = () => {
    // Past forty levels it goes no further in.
    const pad = "  ".repeat(Math.min(depth, 40));
    out.push("\n", pad);
    at = pad.length;
  };
  const flat = (t: string) => put(t === "," || t === ":" ? `${t} ` : t);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t === "{" || t === "[") {
      const end = closes[i]!;
      if (end === i + 1 || at + wide[end + 1]! - wide[i]! <= room) {
        while (i < end) flat(tokens[i++]!);
        put(tokens[end]!);
      } else {
        put(t);
        depth++;
        line();
      }
    } else if (t === "}" || t === "]") {
      depth--;
      line();
      put(t);
    } else if (t === ",") {
      put(t);
      line();
    } else flat(t);
  }
  return out.join("");
}

export const pretty = (value: unknown, room: number) => format(JSON.stringify(value), room);
