/** The experience layer, as React has it: settings nest, the reader wins, and motion only follows what happened. */
import { Component, inject, InjectionToken, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { injectMotion, ParergonExperience } from "../experience/index";
import { ParergonRun } from "../runs/index";
import { ParergonChart, type ChartSpec } from "../viz/index";
import { standardRegistry } from "../src/public-api";
import { compileArtifact, createRunStore, type RunEvent } from "@parergon/core/runs";
import { partByReact } from "./react.mjs";

const played: { on: string; frames: Keyframe[]; ms: unknown }[] = [];
beforeEach(() => {
  played.length = 0;
  Element.prototype.animate = vi.fn(function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
    played.push({ on: this.getAttribute("class")!, frames, ms: options.duration });
    return { finish() {} } as unknown as Animation;
  }) as never;
});
afterEach(() => {
  document.body.replaceChildren();
  delete (Element.prototype as Partial<Element>).animate;
});

@Component({ selector: "x-probe", template: `{{ m().animate }} {{ m().recipe.primitive }} {{ m().durationMs }}` })
class Probe {
  readonly m = injectMotion("artifact.hydrate");
}
const made = async <T>(type: new () => T) => {
  const f = TestBed.createComponent(type);
  document.body.append(f.nativeElement);
  await f.whenStable();
  return f;
};

it("sets what React sets, and nested settings never turn motion back on", async () => {
  @Component({ imports: [ParergonExperience, Probe], template: `<parergon-experience profile="balanced" density="compact" [motion]="{ durationScale: 2 }"><x-probe /><parergon-experience profile="expressive" [motion]="{ reducedMotion: 'reduce' }"><x-probe /><parergon-experience [motion]="{ reducedMotion: 'system' }"><x-probe /></parergon-experience></parergon-experience></parergon-experience>` })
  class App {}
  const { nativeElement: el } = await made(App);
  expect([...el.querySelectorAll("x-probe")].map((p) => p.textContent)).toEqual(["true rise 640", "false clip 0", "false clip 0"]);
  const said = (e: Element) => Object.fromEntries([...e.attributes].filter((a) => /^data-prg|^class$/.test(a.name)).map((a) => [a.name, a.value]));
  const vars = (e: HTMLElement) => [...e.style].filter((n) => n.startsWith("--")).sort().map((n) => `${n}:${e.style.getPropertyValue(n)}`);
  const want = await partByReact("experience/index.js", "ParergonExperience", { profile: "balanced", density: "compact", motion: { durationScale: 2 } });
  const [ours, theirs] = [el.querySelector(".prg-experience") as HTMLElement, want.host.querySelector(".prg-experience") as HTMLElement];
  expect(said(ours)).toEqual(said(theirs));
  expect(vars(ours)).toEqual(vars(theirs));
  expect(vars(ours).length).toBe(36);
  want.unmount();
});

const from = { v: 1, runId: "r" } as const;
const STORE = new InjectionToken<ReturnType<typeof createRunStore>>("store");
@Component({ imports: [ParergonExperience, ParergonRun], template: `<parergon-experience profile="balanced"><parergon-run [store]="store" [history]="past()" /></parergon-experience>` })
class Live {
  readonly store = inject(STORE);
  readonly past = signal(false);
}
const begun = () => {
  const store = createRunStore({ registry: standardRegistry });
  store.push({ ...from, seq: 0, type: "run.start" } as RunEvent);
  TestBed.configureTestingModule({ providers: [{ provide: STORE, useValue: store }] });
  return store;
};

it("plays a step's arrival, its mark settling and the artifact filling in, each once", async () => {
  const store = begun();
  store.push({ ...from, seq: 1, type: "step.attempt", stepId: "old", attempt: 1, label: "Open", status: "running" } as RunEvent);
  const f = await made(Live);
  await f.whenStable();
  expect(played).toEqual([]);
  store.push({ ...from, seq: 2, type: "artifact.reserved", artifactId: "a", kind: "figure", title: "Total" } as RunEvent);
  store.push({ ...from, seq: 3, type: "step.attempt", stepId: "s", attempt: 1, label: "Read", status: "running" } as RunEvent);
  await f.whenStable();
  expect(played.map((p) => p.on)).toEqual(["prg-run-step"]);
  store.push({ ...from, seq: 4, type: "step.attempt", stepId: "s", attempt: 1, status: "done" } as RunEvent);
  store.push({ ...from, seq: 5, type: "artifact.hydrated", artifactId: "a", revision: 1, surface: compileArtifact("a", { kind: "metric", label: "Total", path: "/t" }), data: { t: 1 } } as RunEvent);
  await f.whenStable();
  expect(played.map((p) => p.on)).toEqual(["prg-run-step", "prg-run-mark", "prg-run-place"]);
});

it("moves nothing drawn from history", async () => {
  const store = begun();
  const f = TestBed.createComponent(Live);
  f.componentInstance.past.set(true);
  document.body.append(f.nativeElement);
  await f.whenStable();
  store.push({ ...from, seq: 1, type: "step.attempt", stepId: "s", attempt: 1, label: "Read", status: "running" } as RunEvent);
  await f.whenStable();
  expect(played).toEqual([]);
});

const chart = (mark: "bar" | "line"): ChartSpec => ({ id: "v", title: "V", mark, x: { key: "m", label: "M", semantic: "category" }, series: [{ id: "v", key: "v", label: "V", semantic: "count" }] });
it("moves a chart by the recipe of the profile around it", async () => {
  const seen: unknown[] = [];
  const painter = () => ({ mount() {}, resize() {}, setHighlight() {}, setFocus() {}, destroy() {}, pixelToIndex: () => null, update: (_c: unknown, _t: unknown, move: unknown) => void seen.push(move) }) as never;
  @Component({ imports: [ParergonExperience, ParergonChart], template: `<parergon-experience profile="balanced"><parergon-chart [spec]="spec()" [data]="rows()" [painter]="painter" /></parergon-experience>` })
  class App {
    readonly spec = signal(chart("bar"));
    readonly rows = signal([{ m: "a", v: 1 }, { m: "b", v: 2 }]);
    readonly painter = painter;
  }
  const f = await made(App);
  seen.length = 0;
  f.componentInstance.rows.set([{ m: "a", v: 3 }, { m: "b", v: 2 }]);
  await f.whenStable();
  f.componentInstance.spec.set(chart("line"));
  await f.whenStable();
  expect(seen).toMatchObject([{ kind: "move", durationMs: 220 }, { kind: "morph", durationMs: 420 }]);
  [...f.nativeElement.querySelectorAll("button")].find((b: HTMLElement) => b.textContent === "Table").click();
  await f.whenStable();
  expect(played.map((p) => [p.on, p.ms])).toEqual([["prg-viz-view", 200]]);
});
