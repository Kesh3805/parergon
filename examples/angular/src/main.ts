import "@parergon/angular/styles.css";
import { Component, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { ParergonMessage, standardRegistry } from "@parergon/angular";
import { createEngineStore } from "@parergon/core";

// What the model chose: words, and which figures to show. The figures come from data, below.
const answer = {
  id: "q3",
  status: "complete",
  parts: [
    { type: "text", id: "t1", text: "Revenue grew in the third quarter, led by the North region. Churn held steady." },
    {
      type: "surface",
      id: "s1",
      surface: {
        id: "s1",
        revision: 0,
        rootId: "root",
        nodes: {
          root: { id: "root", type: "Stack", props: {}, children: ["kpis", "trend", "split", "table", "trip", "note"] },
          trend: { id: "trend", type: "LineChart", props: { title: "Revenue by month", data: { path: "/months" }, x: "month", y: ["north", "south"], labels: ["North", "South"], unit: "USD" } },
          split: { id: "split", type: "Grid", props: { columns: 2 }, children: ["bars", "mix"] },
          bars: { id: "bars", type: "BarChart", props: { title: "Churn by plan", data: { path: "/plans" }, x: "plan", y: ["churn"], unit: "%" } },
          mix: { id: "mix", type: "DonutChart", props: { title: "Revenue by channel", data: { path: "/channels" }, label: "channel", value: "revenue", unit: "USD" } },
          kpis: { id: "kpis", type: "Grid", props: { columns: 3 }, children: ["rev", "churn", "nps"] },
          rev: { id: "rev", type: "Kpi", props: { label: "Revenue", value: { path: "/revenue" }, unit: "USD", delta: { path: "/change" }, deltaLabel: "vs Q2", goodWhen: "up" } },
          churn: { id: "churn", type: "Kpi", props: { label: "Churn", value: { path: "/churn" }, unit: "%", delta: { path: "/churnChange" }, goodWhen: "down" } },
          nps: { id: "nps", type: "Kpi", props: { label: "NPS", value: { path: "/nps" } } },
          table: { id: "table", type: "Table", props: { caption: "Revenue by region", rows: { path: "/regions" }, rowKey: "region", columns: [{ key: "region", label: "Region" }, { key: "revenue", label: "Revenue", unit: "USD" }, { key: "share", label: "Share", unit: "%" }] } },
          trip: {
            id: "trip",
            type: "Calculation",
            props: { label: "Offsite budget", stateKey: "trip", how: "multiply", unit: "USD", note: "Before flights.", terms: [{ label: "Days", value: { path: "/offsite/days" } }, { label: "Daily budget", value: { path: "/offsite/daily" }, unit: "USD" }] },
          },
          note: { id: "note", type: "Callout", props: { title: "Provisional", text: "September closes on the 5th; these figures may move.", tone: "warning" } },
        },
      },
    },
  ],
};

const data = {
  revenue: 4_812_000,
  change: 382_000,
  churn: 2.1,
  churnChange: -0.3,
  nps: null,
  offsite: { days: 3, daily: 4_500 },
  months: ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"].map((month, i) => ({ month, north: 590_000 + i * 21_000 + (i === 3 ? -38_000 : 0), south: 452_000 + i * 6_000 })),
  plans: [{ plan: "Starter", churn: 3.8 }, { plan: "Team", churn: 2.2 }, { plan: "Business", churn: 1.4 }, { plan: "Enterprise", churn: 0.6 }],
  channels: [{ channel: "Direct", revenue: 2_610_000 }, { channel: "Partners", revenue: 1_390_000 }, { channel: "Online", revenue: 812_000 }],
  regions: [
    { region: "North", revenue: 1_920_000, share: 39.9 },
    { region: "South", revenue: 1_410_000, share: 29.3 },
    { region: "East", revenue: 902_000, share: 18.7 },
    { region: "West", revenue: 580_000, share: 12.1 },
  ],
};

const fence = "```";
const streamedAnswer = String.raw`## Why the North led

Three things moved revenue in the **North** region this quarter:

1. Two enterprise renewals closed early, worth *$240,000* between them.
2. Partner sales rose for the third month running.
3. Churn on the Starter plan fell to 3.8%.

| Region | Revenue | Change |
| --- | ---: | ---: |
| North | $1,920,000 | +9.4% |
| South | $1,410,000 | +2.1% |

The quarter's growth rate is $g = \frac{r_{Q3} - r_{Q2}}{r_{Q2}}$, about 8.6%. To fetch the same figures:

${fence}ts
const q3 = await revenue({ quarter: "2026-Q3", by: "region" });
${fence}

- [x] September invoices sent
- [ ] Audit closes on the 5th

See the [revenue guide](https://parergon.ostriumlabs.org/docs/) for how these are counted.
`;
const words = streamedAnswer.split(/(?<=[ \n])/);

@Component({
  selector: "app-root",
  imports: [ParergonMessage],
  template: `
    <header>
      <h1>Parergon in Angular</h1>
      <p class="note">The model chose the components; every figure comes from the app's data. NPS has no value, and says so.</p>
    </header>
    <parergon-message [message]="answer" [data]="data" theme="light" />
    <button type="button" (click)="stream()">Stream an answer</button>
    @if (streamed()) { <parergon-message [store]="store" messageId="live" theme="light" /> }
  `,
})
class App {
  answer = answer;
  data = data;
  store = createEngineStore({ registry: standardRegistry });
  streamed = signal(false);
  private seq = 0;

  stream() {
    this.store.remove("live");
    this.seq = 0;
    const ev = (type: string, rest: object = {}) => ({ v: 1, messageId: "live", streamId: "s", seq: this.seq++, type, ...rest });
    this.store.dispatch(ev("message.start"));
    this.streamed.set(true);
    words.forEach((w, i) => setTimeout(() => this.store.dispatch(ev("text.delta", { partId: "t", delta: w })), 24 * (i + 1)));
    setTimeout(() => this.store.dispatch(ev("message.end")), 24 * (words.length + 1));
  }
}

bootstrapApplication(App).catch((e) => console.error(e));
