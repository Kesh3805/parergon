/** What a reader changed in an answer reaches the app: the same report React gives (packages/react/test/changes.test.tsx). */
import { TestBed } from "@angular/core/testing";
import { changesForModel, ParergonMessage, type ReaderChange } from "../src/public-api";

const nodes = {
  root: { type: "Stack", props: {}, children: ["plan", "days", "total"] },
  plan: { type: "Select", props: { label: "Plan", stateKey: "plan", options: [{ value: "p", label: "Pro" }, { value: "t", label: "Team" }], defaultValue: "p" } },
  days: { type: "Slider", props: { label: "Days", stateKey: "days", min: 1, max: 30, defaultValue: 9 } },
  total: { type: "Calculation", props: { label: "Trip budget", stateKey: "total", how: "multiply", unit: "JPY", terms: [{ label: "Days", value: { state: "days" } }, { label: "Daily", value: { path: "/daily" }, unit: "JPY" }] } },
};
const message = { id: "m", status: "complete", data: { daily: 100 }, parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes: Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, { id, ...n }])) } }] };

it("says each change, the figure that moved with it, and nothing once it is put back", async () => {
  const f = TestBed.createComponent(ParergonMessage);
  const told: (readonly ReaderChange[])[] = [];
  f.componentInstance.changed.subscribe((c) => told.push(c));
  f.componentRef.setInput("message", message);
  await f.whenStable();
  expect(told).toEqual([]);
  const move = async (to: string) => {
    const slider = (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type="range"]')!;
    slider.value = to;
    slider.dispatchEvent(new Event("input"));
    slider.dispatchEvent(new Event("change"));
    await f.whenStable();
  };
  await move("12");
  expect(told.at(-1)!.map((c) => [c.label, c.from, c.to, c.kind])).toEqual([["Days", 9, 12, "choice"], ["Trip budget", 900, 1200, "result"]]);
  expect(changesForModel(told.at(-1)!)).toContain('- "Days": from 9 to 12');
  const count = told.length;
  f.componentRef.setInput("id", "other");
  await f.whenStable();
  expect(told).toHaveLength(count);
  await move("9");
  expect(told.at(-1)).toEqual([]);
});
