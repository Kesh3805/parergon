/** Colours code at build time, so a page ships no highlighter. Handles what the samples use. */
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const WORDS = "import|export|from|default|const|let|function|return|async|await|for|while|if|else|new|throw|try|catch|type|interface|as|of|in|readonly|extends|true|false|null|undefined|typeof|void";
const TS = new RegExp(
  [
    String.raw`(//[^\n]*|/\*[\s\S]*?\*/)`,
    String.raw`("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|` + "`(?:[^`\\\\]|\\\\.)*`)",
    String.raw`\b(${WORDS})\b`,
    String.raw`\b(\d[\d_.]*)\b`,
    String.raw`(</?[A-Za-z][\w.]*)`,
  ].join("|"),
  "g",
);
const JSON_TEXT = /("(?:[^"\\]|\\.)*")(?=\s*:)|("(?:[^"\\]|\\.)*")|\b(true|false|null)\b|(-?\b\d[\d.eE+-]*)/g;
const SHELL = /(#[^\n]*)/g;

const RULES: Record<string, readonly [RegExp, readonly string[]]> = {
  ts: [TS, ["note", "str", "key", "num", "tag"]],
  tsx: [TS, ["note", "str", "key", "num", "tag"]],
  json: [JSON_TEXT, ["tag", "str", "key", "num"]],
  sh: [SHELL, ["note"]],
};

export function highlight(code: string, language: string): string {
  const rule = RULES[language];
  if (!rule) return escape(code);
  const [pattern, kinds] = rule;
  let out = "";
  let at = 0;
  for (const m of code.matchAll(pattern)) {
    out += `${escape(code.slice(at, m.index))}<span class="t-${kinds[m.slice(1).findIndex(Boolean)]}">${escape(m[0])}</span>`;
    at = m.index + m[0].length;
  }
  return out + escape(code.slice(at));
}
