import "@parergon/angular/styles.css";
import { Component, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { ParergonMessage, provideParergon, standardRegistry, type HostActions } from "@parergon/angular";
import { createEngineStore } from "@parergon/core";
import { Answers } from "./answers.js";
import { Entries } from "./entries.js";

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

// An answer to work with: the controls write local state, and the table, the chart and the sums follow it.
const plan = {
  id: "offsite",
  status: "complete",
  parts: [
    { type: "text", id: "t1", text: "Three places fit the dates. Change the plan and the budget follows." },
    {
      type: "surface",
      id: "s1",
      surface: {
        id: "s1",
        revision: 0,
        rootId: "root",
        nodes: {
          root: { id: "root", type: "Stack", props: {}, children: ["views", "form"] },
          views: { id: "views", type: "Tabs", props: { labels: ["Plan", "Places", "Progress"] }, children: ["plan", "places", "progress"] },
          plan: { id: "plan", type: "Stack", props: {}, children: ["place", "sliders", "cover", "stay", "extra", "total"] },
          place: { id: "place", type: "Choices", props: { label: "Where", stateKey: "rate", options: { path: "/places" }, valueKey: "rate", labelKey: "place", detailKey: "note", amountKey: "rate", unit: "USD", amountLabel: "a night", defaultValue: { path: "/places/0/rate" } } },
          sliders: { id: "sliders", type: "Grid", props: { columns: 2 }, children: ["nights", "rooms"] },
          nights: { id: "nights", type: "Slider", props: { label: "Nights", stateKey: "nights", min: 1, max: 10, defaultValue: 3 } },
          rooms: { id: "rooms", type: "Stepper", props: { label: "Rooms", stateKey: "rooms", min: 1, max: 20, defaultValue: 8 } },
          cover: { id: "cover", type: "Switch", props: { label: "Add cancellation cover", stateKey: "cover", defaultValue: true } },
          stay: { id: "stay", type: "Calculation", props: { label: "Rooms and nights", stateKey: "stay", how: "multiply", unit: "USD", terms: [{ label: "Rate", value: { state: "rate" }, unit: "USD" }, { label: "Nights", value: { state: "nights" } }, { label: "Rooms", value: { state: "rooms" } }] } },
          extra: { id: "extra", type: "Calculation", props: { label: "Cover", stateKey: "extra", how: "multiply", unit: "USD", terms: [{ label: "Cover", value: { state: "cover" } }, { label: "Price", value: { path: "/cover" }, unit: "USD" }] } },
          total: { id: "total", type: "Calculation", props: { label: "Total", stateKey: "total", how: "add", unit: "USD", terms: [{ label: "Stay", value: { state: "stay" } }, { label: "Cover", value: { state: "extra" } }] } },
          places: { id: "places", type: "Stack", props: {}, children: ["filters", "rank", "compared"] },
          filters: { id: "filters", type: "Grid", props: { columns: 2 }, children: ["region", "season"] },
          region: { id: "region", type: "Select", props: { label: "Region", stateKey: "region", options: ["Coast", "Hills"], defaultValue: "Coast" } },
          season: { id: "season", type: "Segmented", props: { label: "Season", stateKey: "season", options: ["Spring", "Autumn"], defaultValue: "Autumn" } },
          rank: { id: "rank", type: "Ranking", props: { title: "Score from past guests", data: { path: "/scores", pipe: [{ filter: { field: "season", eq: { state: "season" } } }, { filter: { field: "region", eq: { state: "region" } } }] }, label: "place", value: "score", change: "change", selectKey: "picked" } },
          compared: { id: "compared", type: "BarChart", props: { title: "Rooms free", data: { path: "/scores", pipe: [{ filter: { field: "season", eq: { state: "season" } } }, { filter: { field: "region", eq: { state: "region" } } }] }, x: "place", y: ["free"], selectKey: "picked" } },
          progress: { id: "progress", type: "Stack", props: {}, children: ["ready", "steps", "why"] },
          ready: { id: "ready", type: "Gauge", props: { label: "Replies in", value: { path: "/replies" }, max: { path: "/invited" } } },
          steps: { id: "steps", type: "Steps", props: { title: "Booking", items: { path: "/steps" }, labelKey: "step", statusKey: "status", detailKey: "by" } },
          why: { id: "why", type: "Accordion", props: { title: "Why the deposit waits" }, children: ["because"] },
          because: { id: "because", type: "Text", props: { text: "The venue holds rooms for five days without one, and replies close on Friday." } },
          form: { id: "form", type: "Form", props: { title: "Hold these rooms", submitLabel: "Hold rooms", onSubmit: { action: "hold", payload: { nights: { state: "nights" }, rooms: { state: "rooms" }, total: { state: "total" }, from: { state: "from" }, note: { state: "note" }, quiet: { state: "quiet" } } } }, children: ["from", "note", "quiet"] },
          from: { id: "from", type: "TextField", props: { label: "First night", stateKey: "from", kind: "date", defaultValue: "2026-10-12" } },
          note: { id: "note", type: "TextField", props: { label: "Note for the venue", stateKey: "note", kind: "multiline", placeholder: "Optional" } },
          quiet: { id: "quiet", type: "Checkbox", props: { label: "Ask for the quiet wing", stateKey: "quiet" } },
        },
      },
    },
  ],
};
const planData = {
  places: [{ place: "Harbour House", rate: 180, note: "Two meeting rooms, ten minutes from the station" }, { place: "The Old Mill", rate: 145, note: "One large hall" }, { place: "Ridge Lodge", rate: 160, note: "Above the tree line, so plan the drive" }],
  cover: 420,
  scores: [
    { place: "Harbour House", region: "Coast", season: "Autumn", score: 9.1, change: 0.4, free: 14 },
    { place: "Dune Hotel", region: "Coast", season: "Autumn", score: 8.6, change: -0.2, free: 22 },
    { place: "Pier Rooms", region: "Coast", season: "Autumn", score: 7.9, change: 0, free: 9 },
    { place: "Harbour House", region: "Coast", season: "Spring", score: 8.2, change: 0.1, free: 6 },
    { place: "Dune Hotel", region: "Coast", season: "Spring", score: 8.8, change: 0.5, free: 18 },
    { place: "Pier Rooms", region: "Coast", season: "Spring", score: 8.4, change: 0.3, free: 12 },
    { place: "The Old Mill", region: "Hills", season: "Autumn", score: 8.9, change: 0.2, free: 11 },
    { place: "Ridge Lodge", region: "Hills", season: "Autumn", score: 9.3, change: 0.1, free: 16 },
    { place: "The Old Mill", region: "Hills", season: "Spring", score: 9, change: 0.6, free: 8 },
    { place: "Ridge Lodge", region: "Hills", season: "Spring", score: 8.1, change: -0.4, free: 20 },
  ],
  replies: 17,
  invited: 24,
  steps: [{ step: "Pick dates", status: "done" }, { step: "Collect replies", status: "active", by: "Closes Friday" }, { step: "Pay the deposit", status: "todo" }],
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
  imports: [Answers, Entries, ParergonMessage],
  template: `
    <header>
      <h1>Parergon in Angular</h1>
      <p class="note">The model chose the components; every figure comes from the app's data. NPS has no value, and says so.</p>
    </header>
    <parergon-message [message]="answer" [data]="data" />
    <h2>An answer to work with</h2>
    <p class="note">The controls change local state; the app runs the one action it registered.</p>
    <parergon-message [message]="plan" [data]="planData" [actions]="actions" />
    <button type="button" class="go" (click)="stream()">Stream an answer</button>
    @if (streamed()) { <parergon-message [store]="store" messageId="live" /> }
    <app-answers />
    <app-entries />
  `,
})
class App {
  answer = answer;
  data = data;
  plan = plan;
  planData = planData;
  actions: HostActions = {
    hold: {
      confirm: (p) => `Hold ${p?.["rooms"]} rooms for ${p?.["nights"]} nights?`,
      handler: async (p) => {
        // Your server would check who is asking, then do it.
        await new Promise((r) => setTimeout(r, 900));
        if (!p?.["from"]) throw new Error("Pick a first night");
        return { message: "Held for five days" };
      },
    },
  };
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

// What every answer on the page shares.
bootstrapApplication(App, { providers: [provideParergon({ theme: "system", onDiagnostic: (d) => console.warn(d.code, d.message) })] }).catch((e) => console.error(e));
