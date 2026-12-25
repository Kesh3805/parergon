/**
 * Every card beside the built-in catalog, held to React's: how it is drawn from ordinary and from awkward data, and
 * what it does when each of its controls is used. The samples are the Studio's.
 */
import { ANALYSIS_HARD } from "../../../apps/studio/src/analysis-fixtures";
import { FIXTURES, fixtureMessage, type Fixture } from "../../../apps/studio/src/catalog-fixtures";
import { agentCatalog } from "../agents/index";
import { extraCatalog } from "../extras/index";
import { businessCatalog, designCatalog, packs, suggest } from "../packs/index";
import { defaultCatalog } from "../src/public-api";
import { outline, show, violations } from "./helpers";
import { drawnByReact, reactCards } from "./react.mjs";

afterEach(() => document.body.replaceChildren());

const cards = { ...extraCatalog, ...businessCatalog, ...designCatalog, ...agentCatalog };
const catalog = { ...defaultCatalog, ...cards };
const urlPolicy = { origins: ["https://docs.example.com", "https://bench.example.org", "https://img.example"] };
const actions = { "catalog.demo": { handler: () => ({ message: "Kept" }) } };
const samples = Object.keys(cards).flatMap((type) => [
  ...(FIXTURES[type] ? [[type, type, FIXTURES[type]] as [string, string, Fixture]] : []),
  ...(ANALYSIS_HARD[type] ?? []).map(({ name, fixture }): [string, string, Fixture] => [`${type}: ${name}`, type, fixture]),
]);

async function both(type: string, fixture: Fixture) {
  const { message, data } = fixtureMessage(type, fixture);
  const want = await drawnByReact({ message, data, mode: "planned" }, { registry: await reactCards(), actions, url: urlPolicy });
  const got = await show({ message, data, catalog, actions, urlPolicy, mode: "planned", motion: "none" });
  const react = () => want.host.querySelector(".prg-surface")!;
  const angular = () => got.el.querySelector(".prg-surface")!;
  const same = (at: string) => vi.waitFor(() => expect({ at, drawn: outline(angular()) }).toEqual({ at, drawn: outline(react()) }), { timeout: 4_000, interval: 20 });
  await vi.waitFor(() => expect(want.host.querySelector("[data-prg-shape]")).toBeNull(), { timeout: 10_000 });
  return { ...got, react, angular, same, unmount: want.unmount };
}

it("has a sample of every card", () => {
  expect(Object.keys(cards).filter((type) => !FIXTURES[type])).toEqual([]);
  expect(Object.keys(cards).length).toBeGreaterThan(55);
});

it.each(samples)("%s", async (_, type, fixture) => {
  const { react, angular, same, codes, unmount } = await both(type, fixture);
  await same("at first");
  expect(codes().filter((c) => c !== "value.missing")).toEqual([]);
  expect(angular().textContent!.trim()).not.toBe("");
  // Each control in turn, the same one on both sides.
  const buttons = (root: Element) => [...root.querySelectorAll<HTMLElement>("button:not(:disabled), summary, input, select")];
  for (let i = 0; i < Math.min(8, buttons(react()).length); i++) {
    const [r, a] = [buttons(react())[i], buttons(angular())[i]];
    if (!r || !a) break;
    for (const el of [r, a]) {
      if (el instanceof HTMLInputElement && /^(range|number|text)$/.test(el.type)) {
        const next = el.type === "text" ? "x" : String(Number(el.min || 0) + (Number(el.step) || 1));
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, next);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      } else el.click();
    }
    // A press may send something, and the next one comes when a person could make it.
    await new Promise((r) => setTimeout(r, 40));
    await same(`after control ${i + 1}`);
  }
  unmount();
});

it.each(["Total", "Receipt", "Loan", "Approval", "Variance", "RunLog"])("%s can be used by everyone", async (type) => {
  const { message, data } = fixtureMessage(type, FIXTURES[type]!);
  const { el } = await show({ message, data, catalog, actions, urlPolicy, mode: "planned" });
  expect(await violations(el)).toEqual([]);
});

it("takes one answer to an approval, however fast a second one comes", async () => {
  const { message, data } = fixtureMessage("Approval", FIXTURES["Approval"]!);
  const sent: unknown[] = [];
  const { el, settle } = await show({ message, data, catalog, actions: { "catalog.demo": { handler: (p: { answer: string }) => void sent.push(p.answer) } }, mode: "planned" });
  for (const b of el.querySelectorAll<HTMLElement>(".prg-a-answers button")) {
    b.click();
    // What a browser does between two presses, and nothing more.
    await Promise.resolve();
  }
  await settle();
  expect(sent).toEqual(["approve"]);
});

it("shows a card's words when it fails, and leaves the rest of the answer", async () => {
  const { message, data } = fixtureMessage("Receipt", FIXTURES["Receipt"]!);
  // A name that cannot be written: the card throws as it is drawn.
  const { businessCatalog: shared } = await import("../packs/index");
  const { drawable } = await import("../cards/index");
  const fails = drawable({ Receipt: { definition: { ...shared["Receipt"]!.definition }, component: (() => { throw new Error("no"); }) as never, fallbackText: () => "A receipt" } });
  const nodes = (message as { parts: { surface: { nodes: Record<string, object> } }[] }).parts[0]!.surface.nodes;
  Object.assign(nodes, { r: { ...nodes["root"], id: "r" }, t: { id: "t", type: "Text", props: { text: "Still here" } }, root: { id: "root", type: "Stack", props: {}, children: ["r", "t"] } });
  const { el, codes } = await show({ message, data, catalog: { ...defaultCatalog, ...fails }, mode: "planned" });
  expect(el.querySelector(".prg-fallback")!.textContent).toContain("A receipt");
  expect(el.textContent).toContain("Still here");
  expect(codes()).toContain("render.error");
});

it("gives a pack's general components to this package's own drawing, and suggests cards for data", () => {
  expect(packs.shop.catalog["Table"]).toBe(defaultCatalog["Table"]);
  const [first] = suggest({ receipt: FIXTURES["Receipt"]!.data }, packs.shop.catalog);
  expect(first?.type).toBe("Receipt");
});
