/**
 * The pages are Markdown files in this repository. This turns the part of Markdown they use into
 * HTML, at build time. It is for our own text only: answers go through the SDK's sanitised renderer.
 */
import { highlight } from "./highlight";

export interface Heading {
  readonly level: 2 | 3;
  readonly id: string;
  readonly text: string;
}
export interface Rendered {
  readonly html: string;
  readonly headings: readonly Heading[];
}

export const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[`*]/g, "");
export const slug = (text: string) => plain(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function inline(text: string): string {
  // Code is set aside first: nothing in it is Markdown, and bold may reach across it.
  const codes: string[] = [];
  return escape(text.replace(/`([^`]+)`/g, (_, code: string) => `\u0001${codes.push(`<code>${escape(code)}</code>`) - 1}\u0002`))
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, href: string) => `<a href="${href}">${label}</a>`)
    .replace(/\u0001(\d+)\u0002/g, (_, n: string) => codes[Number(n)]!);
}

const NAMES: Record<string, string> = { sh: "Terminal", bash: "Terminal", json: "JSON", text: "Text", ts: "TypeScript", tsx: "TypeScript", js: "JavaScript", jsx: "JavaScript", css: "CSS", html: "HTML" };
const LONG = 34;

/** A block of code with its name and a copy button. */
export function codeBlock(code: string, language: string, name?: string): string {
  const text = code.trimEnd();
  const lines = text.split("\n").length;
  const label = escape(name ?? NAMES[language] ?? (language ? language.toUpperCase() : "Text"));
  const more = lines > LONG ? `<button type="button" class="more" data-more>Show all ${lines} lines</button>` : "";
  return `<figure class="code"${more && " data-long"}><figcaption><span>${label}</span><button type="button" data-copy aria-live="polite">Copy</button></figcaption><pre tabindex="0" aria-label="${label}"><code>${highlight(text, language)}</code></pre>${more}</figure>`;
}

const label = (html: string) => html.replace(/<[^>]+>/g, "").replace(/"/g, "&quot;");
const cells = (row: string) =>
  row
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => inline(c.trim().replace(/\\\|/g, "|")));

/** `directive` draws a line such as "::example streaming". */
export function markdown(source: string, directive: (name: string, argument: string) => string): Rendered {
  const headings: Heading[] = [];
  const out: string[] = [];
  const lines = source.replace(/\r/g, "").split("\n");
  let i = 0;
  const take = (test: RegExp) => {
    const taken: string[] = [];
    while (i < lines.length && test.test(lines[i]!)) taken.push(lines[i++]!);
    return taken;
  };
  while (i < lines.length) {
    const line = lines[i]!;
    const heading = /^(##|###) (.+)$/.exec(line);
    const fence = /^```(\w*)\s*(.*)$/.exec(line);
    const call = /^::(\S+)\s*(.*)$/.exec(line);
    if (!line.trim()) i++;
    else if (heading) {
      const level = heading[1]!.length as 2 | 3;
      const id = slug(heading[2]!);
      headings.push({ level, id, text: plain(heading[2]!) });
      out.push(`<h${level} id="${id}"><a href="#${id}">${inline(heading[2]!)}</a></h${level}>`);
      i++;
    } else if (fence) {
      i++;
      const code = take(/^(?!```)/);
      i++;
      out.push(codeBlock(code.join("\n"), fence[1] || "text", fence[2] || undefined));
    } else if (call) {
      out.push(directive(call[1]!, call[2]!.trim()));
      i++;
    } else if (line.startsWith("|")) {
      const [head = "", , ...rows] = take(/^\|/);
      out.push(
        `<div class="scroll" tabindex="0" role="region" aria-label="${headings.length ? `${headings[headings.length - 1]!.text}: ` : ""}${cells(head).filter(Boolean).join(", ").replace(/<[^>]+>/g, "")}"><table><thead><tr>${cells(head).map((c) => (c ? `<th scope="col">${c}</th>` : "<td></td>")).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${cells(r).map((c, n) => (n === 0 ? `<th scope="row">${c}</th>` : `<td data-label="${label(cells(head)[n] ?? "")}">${c}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`,
      );
    } else if (line.startsWith("> ")) out.push(`<aside class="note"><p>${inline(take(/^> /).map((l) => l.slice(2)).join(" "))}</p></aside>`);
    else if (/^(- |\d+\. )/.test(line)) {
      const tag = line.startsWith("- ") ? "ul" : "ol";
      out.push(`<${tag}>${take(/^(- |\d+\. )/).map((l) => `<li>${inline(l.replace(/^(- |\d+\. )/, ""))}</li>`).join("")}</${tag}>`);
    } else out.push(`<p>${inline(take(/^(?!#|```|::|\||> |- |\d+\. )\S/).join(" "))}</p>`);
  }
  return { html: out.join("\n"), headings };
}
