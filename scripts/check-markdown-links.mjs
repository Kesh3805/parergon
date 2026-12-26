import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const root = process.cwd();
const skipDirs = new Set([".git", "node_modules", "dist", "build", ".next", "coverage"]);
const problems = [];
const headingCache = new Map();

function markdownFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skipDirs.has(entry.name)) files.push(...markdownFiles(join(dir, entry.name)));
    } else if (entry.name.endsWith(".md")) {
      files.push(join(dir, entry.name));
    }
  }
  return files;
}

function slug(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^a-z0-9 _-]/g, "")
    .replace(/ /g, "-");
}

function headings(file) {
  if (!headingCache.has(file)) {
    const found = new Set();
    const counts = new Map();
    let inFence = false;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      if (line.trimStart().startsWith("```")) inFence = !inFence;
      if (inFence) continue;
      const match = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
      if (!match) continue;
      const base = slug(match[1]);
      const count = counts.get(base) ?? 0;
      counts.set(base, count + 1);
      found.add(count === 0 ? base : `${base}-${count}`);
    }
    headingCache.set(file, found);
  }
  return headingCache.get(file);
}

for (const file of markdownFiles(root)) {
  let inFence = false;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((rawLine, index) => {
    if (rawLine.trimStart().startsWith("```")) inFence = !inFence;
    if (inFence) return;
    const line = rawLine.replace(/`[^`]*`/g, "");
    for (const match of line.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = match[1].replace(/^<|>$/g, "");
      if (/^(https?:|mailto:|tel:)/.test(target)) continue;
      if (target.startsWith("/")) continue;
      const [pathPart, anchor] = target.split("#");
      const destination = pathPart
        ? resolve(dirname(file), decodeURIComponent(pathPart))
        : file;
      const where = `${relative(root, file)}:${index + 1}`;
      if (!existsSync(destination)) {
        problems.push(`${where} links to missing ${target}`);
      } else if (anchor && destination.endsWith(".md")) {
        if (!headings(destination).has(decodeURIComponent(anchor).toLowerCase())) {
          problems.push(`${where} links to missing heading ${target}`);
        }
      }
    }
  });
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("Markdown links OK");
