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
          root: { id: "root", type: "Stack", props: {}, children: ["kpis", "table", "note"] },
          kpis: { id: "kpis", type: "Grid", props: { columns: 3 }, children: ["rev", "churn", "nps"] },
          rev: { id: "rev", type: "Kpi", props: { label: "Revenue", value: { path: "/revenue" }, unit: "USD", delta: { path: "/change" }, deltaLabel: "vs Q2", goodWhen: "up" } },
          churn: { id: "churn", type: "Kpi", props: { label: "Churn", value: { path: "/churn" }, unit: "%", delta: { path: "/churnChange" }, goodWhen: "down" } },
          nps: { id: "nps", type: "Kpi", props: { label: "NPS", value: { path: "/nps" } } },
          table: { id: "table", type: "Table", props: { caption: "Revenue by region", rows: { path: "/regions" }, rowKey: "region", columns: [{ key: "region", label: "Region" }, { key: "revenue", label: "Revenue", unit: "USD" }, { key: "share", label: "Share", unit: "%" }] } },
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
  regions: [
    { region: "North", revenue: 1_920_000, share: 39.9 },
    { region: "South", revenue: 1_410_000, share: 29.3 },
    { region: "East", revenue: 902_000, share: 18.7 },
    { region: "West", revenue: 580_000, share: 12.1 },
  ],
};

const words = "Streaming works the same way: the store takes events as they arrive, and the message follows it. ".split(/(?<= )/);

@Component({
  selector: "app-root",
  imports: [ParergonMessage],
  template: `
    <h1>Parergon in Angular</h1>
    <p class="note">The model chose the components; every figure comes from the app's data. NPS has no value, and says so.</p>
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
    words.forEach((w, i) => setTimeout(() => this.store.dispatch(ev("text.delta", { partId: "t", delta: w })), 60 * (i + 1)));
    setTimeout(() => this.store.dispatch(ev("message.end")), 60 * (words.length + 1));
  }
}

bootstrapApplication(App).catch((e) => console.error(e));
