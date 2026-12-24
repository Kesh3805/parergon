// The optional entries: a run in a workspace, the grid, a larger chart and a gated action.
import "@parergon/angular/runs.css";
import "@parergon/angular/grid.css";
import "@parergon/angular/viz.css";
// The gate uses shapes from three other files, so they come first.
import "@parergon/angular/extras.css";
import "@parergon/angular/packs.css";
import "@parergon/angular/agents.css";
import "@parergon/angular/gate.css";
import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { PrgScope, standardRegistry } from "@parergon/angular";
import { PrgGatedAction, provideGates, type Plan } from "@parergon/angular/gate";
import { ParergonGrid, type FieldSpec } from "@parergon/angular/grid";
import { compileArtifact, createRunStore, ParergonRun, ParergonWorkspace } from "@parergon/angular/runs";
import { ParergonChart, PrgVizGroup, type AskContext, type ChartSpec } from "@parergon/angular/viz";

const months = ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"].map((month, i) => ({ month, revenue: 1_042_000 + i * 27_000 + (i === 3 ? -38_000 : 0), plan: 1_050_000 + i * 20_000 }));
const chart: ChartSpec = {
  id: "revenue",
  title: "Revenue against plan",
  mark: "line",
  x: { key: "month", label: "Month", semantic: "time" },
  series: [
    { id: "actual", key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
    { id: "plan", key: "plan", label: "Plan", semantic: "money", unit: "USD" },
  ],
};

const fields: FieldSpec[] = [
  { key: "store", label: "Store", semantic: "category" },
  { key: "region", label: "Region", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
  { key: "margin", label: "Margin", semantic: "percent" },
];
const stores = Array.from({ length: 2_000 }, (_, i) => ({ store: `Store ${i + 1}`, region: ["North", "South", "East", "West"][i % 4], revenue: 12_000 + ((i * 7_919) % 88_000), margin: ((i * 37) % 400) / 10 }));

// What your server would do: work out the change, then carry out the plan that was read, once.
const refund = {
  label: "Refund this order",
  prepare: async (): Promise<Plan> => {
    await new Promise((r) => setTimeout(r, 500));
    const now = Date.now();
    return {
      id: `plan-${now}`,
      title: "Refund order FH-20418",
      target: "Card ending 4402",
      changes: [{ field: "Refunded", before: 0, after: 239.82, unit: "USD" }, { field: "Order status", before: "Paid", after: "Refunded" }],
      effects: ["Closes the support request"],
      undo: false,
      fingerprint: "v1",
      sentAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 5 * 60_000).toISOString(),
    };
  },
  execute: async () => {
    await new Promise((r) => setTimeout(r, 700));
    return { status: "done", message: "Refunded $239.82." };
  },
};

const text = "Revenue passed plan in September. [[artifact:total]] It ran under plan in July, then recovered. [[artifact:trend]]";
const from = { source: "Finance warehouse", asOf: "2026-10-01", query: "select month, sum(amount) from orders group by month" };
const story: readonly (readonly [wait: number, type: string, body: object])[] = [
  [0, "run.start", {}],
  [100, "artifact.reserved", { artifactId: "total", kind: "figure", title: "September revenue", layout: { minHeight: 96 } }],
  [100, "artifact.reserved", { artifactId: "trend", kind: "chart", title: "Revenue by month", layout: { minHeight: 300 } }],
  [300, "step.attempt", { stepId: "read", attempt: 1, label: "Read the orders", status: "running" }],
  [900, "step.attempt", { stepId: "read", attempt: 1, status: "failed" }],
  [500, "step.attempt", { stepId: "read", attempt: 2, status: "done", meta: { durationMs: 840, source: "Finance warehouse", rowCount: 6 } }],
  [300, "artifact.hydrated", { artifactId: "total", revision: 1, surface: compileArtifact("total", { kind: "metric", label: "September revenue", path: "/revenue", unit: "USD" }), data: months[5], lineage: { ...from, rowCount: 1 } }],
  [600, "artifact.hydrated", { artifactId: "trend", revision: 1, surface: compileArtifact("trend", { kind: "series", title: "Revenue by month", path: "/months", x: "month", y: ["revenue"], unit: "USD" }), data: { months }, lineage: { ...from, rowCount: 6 } }],
  [200, "run.end", { status: "complete" }],
];

@Component({
  selector: "app-entries",
  imports: [ParergonChart, ParergonGrid, ParergonRun, ParergonWorkspace, PrgGatedAction, PrgScope, PrgVizGroup],
  providers: [provideGates({ actions: { refund } })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>A run, and a workspace to keep things in</h2>
    <p class="note">Each figure has its place before its data. One step fails here and works on the second try. Pin a chart or open it when it has arrived.</p>
    <button type="button" class="go" (click)="play()">Play the run again</button>
    <parergon-workspace><parergon-run [store]="run" [text]="text" /></parergon-workspace>
    <h2>A larger chart</h2>
    <p class="note">Use the arrow keys to read it, or drag across it to ask about a span.</p>
    <div prgVizGroup><parergon-chart [spec]="chart" [data]="months" [onAsk]="ask" /></div>
    <h2>Two thousand rows</h2>
    <p class="note">Sort by several columns: hold Shift and press another header.</p>
    <parergon-grid id="stores" title="Stores" [fields]="fields" [data]="stores" [height]="320" [onAsk]="ask" />
    @if (asked()) { <p class="note" role="status">Your chat would get: {{ asked() }}</p> }
    <h2>An action to read before it runs</h2>
    <p class="note">The app's server prepares the plan; approving sends that plan and no other.</p>
    <div prgScope><prg-gated-action action="refund" input="FH-20418" /></div>
  `,
})
export class Entries {
  protected readonly run = createRunStore({ registry: standardRegistry });
  protected readonly text = text;
  protected readonly chart = chart;
  protected readonly months = months;
  protected readonly fields = fields;
  protected readonly stores = stores;
  protected readonly asked = signal("");
  protected readonly ask = (about: AskContext) => this.asked.set(JSON.stringify(about));
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    this.play();
  }

  protected play(): void {
    this.timers.forEach(clearTimeout);
    this.run.reset();
    let at = 0;
    this.timers = story.map(([wait, type, body], seq) => setTimeout(() => this.run.push({ v: 1, runId: "q3", seq, type, ...body }), (at += wait)));
  }
}
