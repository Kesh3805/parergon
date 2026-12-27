/** The skill is read by other people's coding agents. What it names has to be there, in both frameworks. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const skill = read("../../../skills/parergon/SKILL.md");
const [, head = "", body = ""] = skill.split(/^---$/m);

it("has a head that installers accept", () => {
  expect(head).toMatch(/^name: parergon$/m);
  const description = /^description: (.+)$/m.exec(head)?.[1] ?? "";
  expect(description.length).toBeGreaterThan(80);
  expect(description.length).toBeLessThanOrEqual(1024);
  expect(body.split("\n").length).toBeLessThan(200);
});

it("names only entries that the packages have", () => {
  const named = new Set([...skill.matchAll(/@parergon\/(react|angular)((?:\/[a-z-]+)*(?:\.css)?)/g)].map((m) => `${m[1]} .${m[2]}`));
  const has = JSON.parse(read("../package.json")) as { exports: object };
  // Angular's entries are folders with an ng-package.json, and its styles are written out in package.json.
  const angular = Object.keys((JSON.parse(read("../../angular/package.json")) as { exports: object }).exports);
  expect(named.size).toBeGreaterThan(4);
  for (const one of named) {
    const [framework, path] = one.split(" ") as [string, string];
    if (path === ".") continue;
    if (framework === "react") expect(Object.keys(has.exports)).toContain(path);
    else if (path.endsWith(".css")) expect(angular).toContain(path);
    else expect(() => read(`../../angular/${path.slice(2)}/ng-package.json`)).not.toThrow();
  }
});

it("links to pages that exist", () => {
  for (const [, page] of skill.matchAll(/parergon\.ostriumlabs\.org\/docs\/([a-z-]+)\//g)) expect(() => read(`../../../apps/docs/src/pages/${page}.md`)).not.toThrow();
});
