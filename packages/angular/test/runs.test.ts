/** Runs and the workspace, held to React's step by step as events arrive and as the reader acts. */
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { compileArtifact, createRunStore, emptyDock, exportArtifact, hydrateDock, ParergonRun, ParergonWorkspace, serializeDock, type ArtifactRecord, type Dock, type RunStore } from "@parergon/angular/runs";
import { provideParergon, standardRegistry } from "../src/public-api";
import { button, inStep, outline, read, reads, violations, type Step } from "./helpers";
import { partByReact } from "./react.mjs";

beforeEach(() => void vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {}));
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const e = (seq: number, type: string, body: Record<string, unknown> = {}) => ({ v: 1, runId: "r", seq, type, ...body });
const total = compileArtifact("total", { kind: "metric", label: "Revenue", path: "/total", unit: "USD" });
const TEXT = "Revenue came in above plan. [[artifact:total]] The chart is below. [[artifact:nowhere]] Then [[artif";
const hydrate = (seq: number, revision: number, value: number, id = "total") => e(seq, "artifact.hydrated", { artifactId: id, revision, surface: { ...total, id }, data: { total: value }, lineage: { source: "Finance warehouse", asOf: "2026-12-01", rowCount: 1204, query: "select sum(amount) from orders" } });
const story = [
  e(0, "run.start"),
  e(1, "artifact.reserved", { artifactId: "total", kind: "figure", title: "Revenue", layout: { minHeight: 120 } }),
  e(2, "artifact.reserved", { artifactId: "trend", kind: "chart", layout: { minHeight: 280, aspectRatio: 1.6 } }),
  e(3, "step.attempt", { stepId: "q", attempt: 1, label: "Read revenue", status: "running" }),
  e(4, "step.attempt", { stepId: "p", attempt: 1, label: "Read plan", status: "failed" }),
  e(5, "step.attempt", { stepId: "q", attempt: 1, status: "failed" }),
  e(6, "step.attempt", { stepId: "q", attempt: 2, status: "done", meta: { durationMs: 1200, source: "Finance warehouse" } }),
  hydrate(7, 1, 412000),
  e(8, "artifact.failed", { artifactId: "trend", reason: "The query timed out" }),
];

@Component({
  selector: "app-page",
  imports: [ParergonRun, ParergonWorkspace],
  template: `
    @if (workspace()) {
      <parergon-workspace [(dock)]="dock" [now]="now" [onPromote]="promote()" promoteLabel="Add to report"><parergon-run [store]="store()" [text]="text()" [history]="history()" /></parergon-workspace>
    } @else {
      <parergon-run [store]="store()" [text]="text()" [history]="history()" />
    }
  `,
})
class Page {
  readonly workspace = signal(false);
  readonly store = signal<RunStore>(createRunStore({ registry: standardRegistry }));
  readonly text = signal(TEXT);
  readonly history = signal(false);
  readonly dock = signal<Dock>(emptyDock());
  readonly promote = signal<((r: ArtifactRecord) => void) | undefined>(undefined);
  readonly now = () => new Date("2026-12-21T10:00:00Z");
}

async function page(set: (p: Page) => void = () => {}) {
  TestBed.configureTestingModule({ providers: [provideParergon({ motion: "none" })] });
  const f = TestBed.createComponent(Page);
  document.body.append(f.nativeElement);
  set(f.componentInstance);
  await f.whenStable();
  const settle = () => f.whenStable();
  const push = async (event: object) => {
    f.componentInstance.store().push(event);
    await settle();
  };
  const press = async (name: string) => {
    button(f.nativeElement, name).click();
    await settle();
  };
  return { p: f.componentInstance, el: f.nativeElement as HTMLElement, settle, push, press };
}
const markdown = (el: Element) => vi.waitFor(() => expect(el.querySelector(".prg-plain")).toBeNull(), { timeout: 10_000 });

it("draws a run at every event as React does, in each way it can end", async () => {
  const store = createRunStore({ registry: standardRegistry });
  const props = () => ({ run: store.getState(), text: TEXT });
  const { el, p } = await page((p) => p.store.set(store));
  const want = await partByReact("runs/index.js", "ParergonRun", props());
  for (const event of story) {
    store.push(event);
    await want.render(props());
    await vi.waitFor(() => expect(outline(el.querySelector("parergon-run")!, true)).toEqual(outline(want.host.firstElementChild!, true)), { timeout: 10_000 });
  }
  expect(await violations(el)).toEqual([]);
  const before = store.getState()!;
  for (const status of ["complete", "incomplete", "error", "cancelled"]) {
    store.reset(before);
    store.push(e(9, "run.end", { status }));
    p.history.set(status === "complete");
    await want.render({ ...props(), history: status === "complete" });
    await vi.waitFor(() => expect(outline(el.querySelector("parergon-run")!, true)).toEqual(outline(want.host.firstElementChild!, true)), { timeout: 10_000 });
  }
  expect(await violations(el)).toEqual([]);
  want.unmount();
});

it("shows the words alone before there is a run", async () => {
  const { el } = await page((p) => p.text.set("Revenue rose."));
  await markdown(el);
  expect(read(el)).toBe("Revenue rose.");
});

it("never draws an artifact whose figure the plan typed itself", async () => {
  const { el, push } = await page();
  await push(e(0, "run.start"));
  await push(e(1, "artifact.hydrated", { artifactId: "total", revision: 1, surface: { ...total, nodes: { root: { ...total.nodes["root"]!, props: { label: "Revenue", value: 9000000 } } } }, data: {} }));
  expect(el.textContent).not.toContain("9,000,000");
  expect(reads(el, "[role=note]")).toEqual(["The part could not be shown."]);
});

it("a workspace pins, opens, explains, compares and resizes as React's does", async () => {
  const store = createRunStore({ registry: standardRegistry });
  for (const event of [...story, e(9, "artifact.reserved", { artifactId: "more", kind: "figure", title: "Costs" }), hydrate(10, 1, 9, "more")]) store.push(event);
  const { el, settle } = await page((p) => {
    p.store.set(store);
    p.text.set("");
    p.workspace.set(true);
    p.promote.set(() => {});
  });
  const want = await partByReact("runs/index.js", "ParergonRun", { run: store.getState() }, {}, (h, inner, parts) => h(parts["ParergonWorkspace"], { now: () => new Date("2026-12-21T10:00:00Z"), onPromote: () => {}, promoteLabel: "Add to report" }, inner));
  const act = ".prg-place-acts button";
  const [tab, edge] = [".prg-ws-tabs", ".prg-ws-edge"];
  const key = (on: string, key: string): Step => ["keydown", on, { key }];
  await inStep(want.host.firstElementChild!, el.querySelector("parergon-workspace")!, settle, [
    ["click", act, { nth: 0 }],
    ["click", act, { nth: 1 }],
    key(tab, "ArrowRight"),
    key(tab, "End"),
    ["click", act, { nth: 2 }],
    key(tab, "Home"),
    key(edge, "ArrowLeft"),
    key(edge, "End"),
    key(edge, "ArrowLeft"),
    key(edge, "Home"),
    ["pointerdown", edge, { button: 0, clientX: 500 }],
    ["pointermove", edge, { clientX: 420 }],
    ["pointerup", edge],
    ["click", ".prg-ws-acts button", { nth: 1 }],
    ["click", ".prg-dock-open"],
    ["click", ".prg-dock-unpin"],
    key(".prg-ws-drawer", "Escape"),
  ]);
  want.unmount();
  expect(await violations(el)).toEqual([]);
});

it("a pin says when a newer revision has come, and can be compared with it", async () => {
  const { el, push, press, p } = await page((p) => p.workspace.set(true));
  for (const event of story.slice(0, 8)) await push(event);
  await press("Pin Revenue");
  const fresh = () => reads(el, ".prg-dock-fresh");
  expect(fresh()).toEqual(["Current"]);
  await push(hydrate(8, 2, 455000));
  expect(fresh()).toEqual(["Revision 1; 2 is newer"]);
  await press("Open Revenue");
  const drawer = () => el.querySelector<HTMLElement>("aside")!;
  expect(document.activeElement).toBe(drawer().querySelector("h2"));
  expect(drawer().textContent).toContain("The conversation has a newer revision");
  await press("Compare");
  for (const words of ["revision 2 beside the pinned revision 1", "$455,000", "$412,000"]) expect(drawer().textContent).toContain(words);
  expect(await violations(el)).toEqual([]);
  button(el, "Compare").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(drawer()).toBeNull());
  await press("Update the pinned Revenue");
  expect(fresh()).toEqual(["Current"]);
  // What the app keeps is the dock itself, which is checked again when it comes back.
  const kept = JSON.parse(JSON.stringify(serializeDock(p.dock())));
  p.dock.set(emptyDock());
  await vi.waitFor(() => expect(fresh()).toEqual([]));
  p.dock.set(hydrateDock(kept, { registry: standardRegistry }).dock);
  await vi.waitFor(() => expect(fresh()).toEqual(["Current"]));
});

it("focus goes back to the button that opened the drawer", async () => {
  const { el, push, press } = await page((p) => p.workspace.set(true));
  for (const event of story.slice(0, 8)) await push(event);
  await press("Open Revenue");
  await press("Close");
  expect(el.querySelector("aside")).toBeNull();
  expect(document.activeElement).toBe(button(el, "Open Revenue"));
});

it("a pin from a restored conversation is historical, never current", async () => {
  const { el, push, press } = await page((p) => {
    p.workspace.set(true);
    p.history.set(true);
  });
  for (const event of story.slice(0, 8)) await push(event);
  await press("Pin Revenue");
  expect(reads(el, ".prg-dock-fresh")).toEqual(["As of Dec 1, 2026"]);
});

it("promotes an artifact as data with its lineage, and only when the app says what that means", async () => {
  const promote = vi.fn<(r: ArtifactRecord) => void>();
  const { el, push, press, p, settle } = await page((p) => p.workspace.set(true));
  for (const event of story.slice(0, 8)) await push(event);
  await press("Open Revenue");
  expect(button(el, "Add to report")).toBeUndefined();
  p.promote.set(promote);
  await settle();
  await press("Add to report");
  const record = promote.mock.calls[0]![0];
  expect(record).toMatchObject({ runId: "r", artifactId: "total", revision: 1, data: { total: 412000 }, lineage: { source: "Finance warehouse" } });
  expect(JSON.parse(exportArtifact(record))).toMatchObject({ parergon: "artifact", v: 1, artifactId: "total" });
});

it("outside a workspace an artifact is only drawn", async () => {
  const { el, push } = await page();
  for (const event of story.slice(0, 8)) await push(event);
  expect(el.querySelector(".prg-place-acts")).toBeNull();
});
