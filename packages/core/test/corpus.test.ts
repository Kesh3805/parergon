/** What describeData makes of each payload in corpus.ts and corpus-public.ts, and every field it leaves out. Read a change to the snapshot as a reader would see it. */
import { expect, it } from "vitest";
import { compose, describeData, tidy } from "../src/index.js";
import { CORPUS } from "./corpus.js";
import { PUBLIC } from "./corpus-public.js";

/** Every plain value in a payload, with rows folded together: "/orders/*\/total". */
function fieldsOf(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return [...new Set(value.flatMap((v) => fieldsOf(v, `${path}/*`)))];
  if (typeof value === "object" && value !== null) return Object.entries(value).flatMap(([k, v]) => fieldsOf(v, `${path}/${k}`));
  return [path];
}

function read(data: unknown) {
  const says = describeData(data);
  const { surface, diagnostics } = compose({ messageId: "m", data, descriptors: says });
  const nodes = Object.values(surface?.nodes ?? {});
  const drawnBy = says.map((_, i) => JSON.stringify(nodes.filter((n) => n.id.startsWith(`d${i}.`))));
  const isDrawn = (field: string) =>
    says.some((d, i) => {
      if (d.kind === "metric") return d.path === field && drawnBy[i] !== "[]";
      const inside = d.path + (d.kind === "record" ? "/" : "/*/");
      const name = field.slice(inside.length);
      return field.startsWith(inside) && !name.includes("/") && (drawnBy[i]!.includes(`"${name}"`) || drawnBy[i]!.includes(`/${name}"`));
    });
  return {
    draws: nodes.map((n) => n.type).filter((t) => !["Stack", "Grid", "Card", "Section"].includes(t)).join(", ") || "nothing",
    says: says.map((d) => `${d.label}${d.unit ? ` (${d.unit})` : ""}: ${d.kind}${d.measures?.length ? ` of ${d.measures.join(", ")}` : ""}`),
    leavesOut: fieldsOf(data).filter((f) => !isDrawn(f)),
    problems: diagnostics.map((d) => d.message),
  };
}

it("reads each payload as it did, and lists what it leaves out", async () => {
  const lines = [...Object.entries(CORPUS), ...Object.entries(PUBLIC).map(([name, { data }]) => [`public/${name}`, data] as const)].map(([name, data]) => {
    const { draws, says, leavesOut, problems } = read(data);
    return [`${name}: ${draws}`, ...says.map((s) => `  ${s}`), ...leavesOut.map((f) => `  - ${f || "the value itself"}`), ...problems.map((p) => `  ! ${p}`)].join("\n");
  });
  await expect(lines.join("\n\n") + "\n").toMatchFileSnapshot("./corpus.txt");
});

it("reads each public payload once it is tidied, by the names a reader sees", async () => {
  const lines = Object.entries(PUBLIC).map(([name, { data }]) => {
    const { data: rows, issues } = tidy(data);
    const { surface } = compose({ messageId: "m", data: rows, descriptors: describeData(rows) });
    const drawn = Object.values(surface?.nodes ?? {}).flatMap((n) => {
      const props = n.props as { title?: string; caption?: string; label?: string; columns?: { label?: string; key: string }[] };
      if (["Stack", "Grid", "Card", "Section"].includes(n.type)) return [];
      return [`  ${n.type}: ${props.columns ? props.columns.map((c) => c.label ?? c.key).join(", ") : (props.title ?? props.label ?? props.caption ?? "")}`];
    });
    return [name, ...(drawn.length ? drawn : ["  nothing"]), ...issues.map((i) => `  - ${i.path || "all of it"}: ${i.reason}`)].join("\n");
  });
  await expect(lines.join("\n\n") + "\n").toMatchFileSnapshot("./corpus-tidy.txt");
});
