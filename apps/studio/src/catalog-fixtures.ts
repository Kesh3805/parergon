/**
 * One example per built-in component, written as a surface spec and rendered through the real
 * engine (validation, bindings, policy), never as a hand-built React tree. Data is sample data.
 */
import type { JsonValue } from "@parergon/core";
import { agentExamples } from "@parergon/react/agents/examples";
import { packExamples } from "@parergon/react/packs/examples";
import { ANALYSIS_FIXTURES } from "./analysis-fixtures";
import { SET_FIXTURES } from "./set-fixtures";

type Props = { readonly [key: string]: JsonValue };
interface FixtureNode {
  readonly type: string;
  readonly props: Props;
  readonly children?: readonly FixtureNode[];
}
export interface Fixture {
  /** One line on what the component is for. */
  readonly use: string;
  readonly node: FixtureNode;
  readonly data?: JsonValue;
  /** Shown under the example when it does not render the way a reader might expect. */
  readonly note?: string;
}

const text = (t: string, tone?: string): FixtureNode => ({ type: "Text", props: tone ? { text: t, tone } : { text: t } });
const bind = (path: string): JsonValue => ({ path });

const monthly = [
  { month: "2026-01", revenue: 182000 },
  { month: "2026-02", revenue: 175500 },
  { month: "2026-03", revenue: 201250 },
  { month: "2026-04", revenue: 214900 },
];
const share = [
  { region: "North", revenue: 412000 },
  { region: "South", revenue: 288000 },
  { region: "West", revenue: 174000 },
];

export const FIXTURES: { readonly [type: string]: Fixture } = {
  Markdown: { use: "Markdown inside a plan.", node: { type: "Markdown", props: { text: "Revenue rose **4%**. Watch:\n\n- the West region\n- refunds in `2026-03`" } } },
  Heading: { use: "A section heading at level 2, 3 or 4.", node: { type: "Heading", props: { text: "Quarterly review", level: 2 } } },
  Text: { use: "A paragraph, with a default, muted or strong tone.", node: text("Revenue rose 4% on the prior quarter, led by the North region.") },
  Callout: { use: "A note that must stand out: info, success, warning or danger.", node: { type: "Callout", props: { title: "Sample data", text: "These figures are illustrative.", tone: "warning" } } },
  Citation: { use: "Credit a source; links are checked against the URL policy.", node: { type: "Citation", props: { label: "Q1 finance report", source: "Finance team" } } },
  CodeBlock: { use: "Code with a language label and a copy button.", node: { type: "CodeBlock", props: { title: "Install", language: "sh", code: "pnpm add @parergon/react @parergon/core" } } },

  Stack: { use: "Children in a column with a set gap.", node: { type: "Stack", props: { gap: "sm" }, children: [text("First"), text("Second"), text("Third")] } },
  Row: { use: "Children side by side; wraps when narrow.", node: { type: "Row", props: { gap: "md", align: "center" }, children: [text("Left", "strong"), text("Middle"), text("Right", "muted")] } },
  Grid: {
    use: "Equal columns that collapse on small containers.",
    data: { revenue: 774050, orders: 1284, refunds: 12, nps: 61 },
    node: {
      type: "Grid",
      props: { columns: 2 },
      children: [
        { type: "Kpi", props: { label: "Revenue", unit: "USD", value: bind("/revenue") } },
        { type: "Kpi", props: { label: "Orders", value: bind("/orders") } },
        { type: "Kpi", props: { label: "Refunds", value: bind("/refunds") } },
        { type: "Kpi", props: { label: "NPS", value: bind("/nps") } },
      ],
    },
  },
  Card: {
    use: "One story on one card: a figure, its trend and its controls share it without boxes of their own.",
    data: { monthly },
    node: {
      type: "Card",
      props: {},
      children: [
        { type: "Kpi", props: { label: "Revenue so far", unit: "USD", value: { path: "/monthly", pipe: [{ filter: { field: "month", lte: { state: "until" } } }, { sum: "revenue" }] } } },
        { type: "LineChart", props: { title: "By month", unit: "USD", x: "month", y: ["revenue"], data: bind("/monthly") } },
        { type: "Grid", props: { columns: 1 }, children: [{ type: "Select", props: { label: "Up to", stateKey: "until", options: monthly.map((m) => m.month), defaultValue: "2026-04" } }] },
      ],
    },
  },
  Section: { use: "A titled region without a border.", node: { type: "Section", props: { title: "Highlights" }, children: [text("North grew fastest this quarter.")] } },
  Tabs: { use: "Switch between children; the choice is local state.", node: { type: "Tabs", props: { labels: ["Summary", "Detail"], stateKey: "tab" }, children: [text("Revenue is up 4%."), text("North +9%, South +1%, West −2%.")] } },
  Accordion: { use: "Native disclosure for secondary detail.", node: { type: "Accordion", props: { title: "How this was calculated" }, children: [text("Sum of settled invoices, net of refunds.")] } },
  Divider: { use: "A rule between groups.", node: { type: "Stack", props: { gap: "sm" }, children: [text("Above"), { type: "Divider", props: {} }, text("Below")] } },

  Kpi: { use: "One number with a label, unit and change. The value must be bound to data.", data: { revenue: 774050, delta: 31200 }, node: { type: "Kpi", props: { label: "Quarter revenue", unit: "USD", value: bind("/revenue"), delta: bind("/delta"), deltaLabel: "vs last quarter", goodWhen: "up" } } },
  Table: {
    use: "Rows bound to data, with typed, aligned columns.",
    data: { monthly },
    node: { type: "Table", props: { caption: "Monthly revenue", rows: bind("/monthly"), columns: [{ key: "month", label: "Month" }, { key: "revenue", label: "Revenue", unit: "USD", align: "end" }] } },
  },
  KeyValue: { use: "Labelled fields of one record.", data: { deploy: { id: "412", region: "eu-west", p95: 182 } }, node: { type: "KeyValue", props: { title: "Deploy", data: bind("/deploy"), fields: [{ key: "id", label: "Deploy" }, { key: "region", label: "Region" }, { key: "p95", label: "p95 latency", unit: "ms" }] } } },
  Total: {
    use: "A sum to take apart. Press it, then pull a part away: the figure becomes what the rest add up to.",
    data: { monthly },
    node: { type: "Total", props: { label: "Revenue this half", unit: "USD", partWord: "month", name: "month", value: "revenue", parts: bind("/monthly") } },
  },
  Verdict: {
    use: "A label the data has to earn. The component finds the winner, shows what it was judged on, and says when there is a tie.",
    data: { headphones: [{ model: "Aero", weight: 250 }, { model: "Bass", weight: 310 }, { model: "Calm", weight: 254 }, { model: "Dusk", weight: 289 }] },
    node: { type: "Verdict", props: { label: "Lightest", unit: "g", name: "model", by: "weight", pick: "min", data: bind("/headphones") } },
  },
  Calculation: {
    use: "A figure worked out in the open from your data and the reader's controls. Move the nights: the total follows.",
    data: { hotel: { nightly: 18000 } },
    note: "Every term is a pointer to your data or a `{ \"state\": … }` key. A number typed into a term is refused, so the model can say how to work a figure out but cannot make one up.",
    node: {
      type: "Card",
      props: {},
      children: [
        { type: "Slider", props: { label: "Nights", stateKey: "nights", min: 1, max: 14, defaultValue: 5, unit: "nights" } },
        { type: "Calculation", props: { label: "Hotel", stateKey: "stay", how: "multiply", unit: "JPY", terms: [{ label: "Nights", value: { state: "nights" }, unit: "nights" }, { label: "Nightly rate", value: bind("/hotel/nightly"), unit: "JPY" }] } },
      ],
    },
  },
  Statement: {
    use: "A sentence whose figures are bound to data. Press one to see how it was made and where it came from.",
    data: { monthly },
    node: { type: "Statement", props: { text: "The half brought in {total}. The best month reached {best}.", units: { total: "USD", best: "USD" }, values: { total: { path: "/monthly", pipe: [{ sum: "revenue" }] }, best: { path: "/monthly", pipe: [{ max: "revenue" }] } } } },
  },
  Progress: { use: "Progress toward a total.", data: { done: 5, total: 8 }, node: { type: "Progress", props: { label: "Migration", value: bind("/done"), max: bind("/total") } } },
  LineChart: { use: "Change over time; the table is one click away.", data: { monthly }, node: { type: "LineChart", props: { title: "Monthly revenue", unit: "USD", x: "month", y: ["revenue"], data: bind("/monthly") } } },
  BarChart: { use: "Compare magnitudes across categories.", data: { share }, node: { type: "BarChart", props: { title: "Revenue by region", unit: "USD", x: "region", y: ["revenue"], data: bind("/share") } } },
  DonutChart: { use: "Parts of a whole, for a few categories.", data: { share }, node: { type: "DonutChart", props: { title: "Share of revenue", unit: "USD", label: "region", value: "revenue", data: bind("/share") } } },
  Ranking: {
    use: "Largest first. Rows travel to their new places when the data changes: switch the quarter.",
    data: { sales: [["Q1", "North", 520, 3], ["Q1", "West", 435, 8.5], ["Q1", "South", 310, -2.5], ["Q1", "East", 264, 1.2], ["Q2", "West", 600, 37.9], ["Q2", "North", 560, 7.7], ["Q2", "East", 381, 44.3], ["Q2", "South", 322, 3.9]].map(([quarter, region, revenue, change]) => ({ quarter: quarter!, region: region!, revenue: (revenue as number) * 1000, change: change! })) },
    node: {
      type: "Card",
      props: {},
      children: [
        { type: "Segmented", props: { label: "Quarter", stateKey: "quarter", options: ["Q1", "Q2"], defaultValue: "Q1" } },
        { type: "Ranking", props: { title: "Revenue by region", label: "region", value: "revenue", unit: "USD", change: "change", changeUnit: "%", data: { path: "/sales", pipe: [{ filter: { field: "quarter", eq: { state: "quarter" } } }] } } },
      ],
    },
  },
  Gauge: {
    use: "How far along one figure is. The arc sweeps to each new value: move the week.",
    data: { weeks: [12, 31, 46, 58, 71, 84].map((ready, i) => ({ week: i + 1, ready })) },
    node: {
      type: "Card",
      props: {},
      children: [
        { type: "Gauge", props: { label: "Ready to launch", unit: "%", value: { path: "/weeks", pipe: [{ filter: { field: "week", eq: { state: "week" } } }, { sum: "ready" }] } } },
        { type: "Slider", props: { label: "Week", stateKey: "week", min: 1, max: 6, defaultValue: 4 } },
      ],
    },
  },
  Sparkline: { use: "A trend in a line of text.", data: { monthly }, node: { type: "Sparkline", props: { label: "Revenue trend", y: "revenue", data: bind("/monthly") } } },

  Select: { use: "Pick one option; the value is local state other nodes can filter on.", node: { type: "Select", props: { label: "Region", stateKey: "region", options: ["North", "South", "West"], defaultValue: "North" } } },
  Slider: { use: "A number in a range, kept as local state.", node: { type: "Slider", props: { label: "Discount", stateKey: "discount", min: 0, max: 30, step: 5, defaultValue: 10, unit: "%" } } },
  TextField: { use: "Typed text, a number or a date, kept as local state. It has no password kind.", node: { type: "TextField", props: { label: "Project name", stateKey: "project", placeholder: "Quarterly review" } } },
  Checkbox: { use: "A yes or no, kept as local state.", node: { type: "Checkbox", props: { label: "Include refunds", stateKey: "refunds", defaultValue: true } } },
  Segmented: { use: "Pick one of a few, all in view; the pill travels to the choice.", node: { type: "Segmented", props: { label: "View", stateKey: "view", options: ["Day", "Week", "Month"], defaultValue: "Week" } } },
  Switch: { use: "On or off, in effect at once.", node: { type: "Switch", props: { label: "Compare with last year", stateKey: "compare", defaultValue: true } } },
  Stepper: { use: "A small count, one step at a time; only the digit that changed rolls.", node: { type: "Stepper", props: { label: "Guests", stateKey: "guests", min: 1, max: 12, defaultValue: 4 } } },
  Choices: {
    use: "Pick one of the host's options, each with its own words and figure. Figures must be bound.",
    data: { plans: [{ plan: "Starter", price: 8, seats: "Up to 10 seats" }, { plan: "Team", price: 14, seats: "Up to 50 seats" }, { plan: "Business", price: 24, seats: "Unlimited seats" }] },
    node: { type: "Choices", props: { label: "Plan", stateKey: "plan", options: bind("/plans"), valueKey: "plan", amountKey: "price", unit: "USD", amountLabel: "per seat", detailKey: "seats", defaultValue: "Team" } },
  },
  Button: { use: "Calls a host action the host registered.", node: { type: "Button", props: { label: "Export report", variant: "primary", onPress: { action: "catalog.demo", payload: { from: "Button" } } } } },
  Form: {
    use: "Groups inputs and calls an action with the values its payload names.",
    node: {
      type: "Form",
      props: { title: "Notify me", submitLabel: "Save", onSubmit: { action: "catalog.demo", payload: { channel: { state: "channel" }, digest: { state: "digest" } } } },
      children: [
        { type: "Select", props: { label: "Channel", stateKey: "channel", options: ["Email", "Slack"], defaultValue: "Email" } },
        { type: "Checkbox", props: { label: "Weekly digest", stateKey: "digest" } },
      ],
    },
  },

  Image: {
    use: "An image with required alt text; the source must pass the URL policy.",
    node: { type: "Image", props: { src: "https://example.com/revenue.png", alt: "Revenue by month, rising from January to April", caption: "Figure 1" } },
    note: "Shown as its alt text: this page allows no image origins, so the default URL policy blocks the source.",
  },
  Checklist: {
    use: "Tasks with a done count.",
    data: { tasks: [{ label: "Freeze schema", done: true }, { label: "Run migration", done: true }, { label: "Backfill data", done: false }] },
    node: { type: "Checklist", props: { title: "Launch", items: bind("/tasks"), labelKey: "label", doneKey: "done" } },
  },
  Steps: {
    use: "Where a process stands. The line fills as steps finish.",
    data: { steps: [{ name: "Build", status: "done", note: "2 min" }, { name: "Test", status: "done", note: "6 min" }, { name: "Roll out", status: "active", note: "25% of traffic" }, { name: "Verify", status: "todo", note: null }] },
    node: { type: "Steps", props: { title: "Release", items: bind("/steps"), labelKey: "name", statusKey: "status", detailKey: "note" } },
  },
  Timeline: {
    use: "Dated milestones, in the order you give.",
    data: { milestones: [{ label: "Alpha", date: "2026-09-01" }, { label: "Beta", date: "2026-11-15" }, { label: "1.0", date: "2027-02-01" }] },
    node: { type: "Timeline", props: { title: "Release plan", items: bind("/milestones"), labelKey: "label", dateKey: "date" } },
  },

  ...SET_FIXTURES,
  ...ANALYSIS_FIXTURES,
  ...({ ...packExamples, ...agentExamples } as unknown as { readonly [type: string]: Fixture }),
};

/** The fixture as a planned message: a single surface, node ids derived from position. */
export function fixtureMessage(type: string, fixture: Fixture): { message: JsonValue; data: JsonValue } {
  const nodes: { [id: string]: JsonValue } = {};
  let n = 0;
  const add = (node: FixtureNode): string => {
    const id = n === 0 ? "root" : `n${n}`;
    n++;
    const children = node.children?.map(add);
    nodes[id] = { id, type: node.type, props: node.props, ...(children ? { children } : {}) };
    return id;
  };
  add(fixture.node);
  const surfaceId = type.toLowerCase();
  return {
    data: fixture.data ?? {},
    message: { id: `catalog-${surfaceId}`, status: "complete", parts: [{ type: "surface", id: surfaceId, surface: { id: surfaceId, revision: 0, rootId: "root", nodes } }] },
  };
}

/** The spec a model would send, for the "Spec" view. */
export function fixtureSpec(type: string, fixture: Fixture): string {
  const { message } = fixtureMessage(type, fixture);
  const part = (message as { parts: { surface: JsonValue }[] }).parts[0]!;
  return JSON.stringify(fixture.data ? { data: fixture.data, surface: part.surface } : { surface: part.surface }, null, 2);
}
