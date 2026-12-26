// Every component and card, from the Studio's samples: alone, two in a grid, and in a card.
import { ANALYSIS_HARD } from "../../../../apps/studio/src/analysis-fixtures";
import { FIXTURES, fixtureMessage, type Fixture } from "../../../../apps/studio/src/catalog-fixtures";

type Node = { id: string; type: string; props: object; children?: string[] };
const within = (message: any, make: (root: string[]) => Record<string, Node>) => {
  const copy = structuredClone(message);
  const surface = copy.parts[0].surface;
  const twin = Object.fromEntries(Object.values(surface.nodes as Record<string, Node>).map((n) => [`b${n.id}`, { ...n, id: `b${n.id}`, ...(n.children ? { children: n.children.map((c) => `b${c}`) } : {}) }]));
  Object.assign(surface.nodes, twin, make([surface.rootId, `b${surface.rootId}`]));
  surface.rootId = "around";
  return copy;
};
const all: [string, Fixture][] = [...Object.entries(FIXTURES), ...Object.entries(ANALYSIS_HARD).flatMap(([type, list]) => list.map(({ id, fixture }): [string, Fixture] => [`${type}-${id}`, fixture]))];
export const samples = all.flatMap(([name, fixture]) => {
  const { message, data } = fixtureMessage(name, fixture);
  return [
    { name, message, data },
    { name: `${name} in a grid`, message: within(message, ([a, b]) => ({ around: { id: "around", type: "Grid", props: { columns: 2 }, children: [a!, b!] } })), data },
    { name: `${name} in a card`, message: within(message, ([a]) => ({ around: { id: "around", type: "Card", props: { title: "Around" }, children: [a!] } })), data },
  ];
});
export const url = { origins: ["https://docs.example.com", "https://bench.example.org", "https://img.example"] };
export const actions = { "catalog.demo": { handler: () => ({ message: "Kept" }) } };
