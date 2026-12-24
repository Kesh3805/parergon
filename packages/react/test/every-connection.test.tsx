import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { readResult } from "../src/describe.js";
import { createAnswer, rowsOf, type OwnComponents } from "../src/headless.js";

/** Each says only what it would draw: a chart its own fields, a table its own columns. Empty is told apart from zero. */
const say = (rows: unknown, keys: readonly string[]) => rowsOf(rows).map((row) => keys.map((k) => `[${k}=${row[k] === undefined ? "absent" : String(row[k])}]`).join("")).join("");
const all = {
  Kpi: ({ props }) => <p>{`[${props.label}=${String(props.value)}]`}</p>,
  KeyValue: ({ props }) => <p>{say([props.data], props.fields!.map((f) => f.key))}</p>,
  Checklist: ({ props }) => <p>{JSON.stringify(props.items)}</p>,
  Timeline: ({ props }) => <p>{JSON.stringify(props.items)}</p>,
  LineChart: ({ props }) => <p>{say(props.data, [props.x, ...props.y])}</p>,
  BarChart: ({ props }) => <p>{say(props.data, [props.x, ...props.y])}</p>,
  DonutChart: ({ props }) => <p>{say(props.data, [props.label, props.value])}</p>,
} satisfies Partial<OwnComponents>;
const Table: OwnComponents["Table"] = ({ props }) => <p>{say(props.rows, props.columns.map((c) => c.key))}</p>;
const types = Object.keys(all) as (keyof typeof all)[];

const RESULTS = {
  "two measures, with an empty value beside a zero": { currency: "USD", monthly: [{ month: "2026-01", revenue: 42000.5, refunds: 1200 }, { month: "2026-02", revenue: 38000, refunds: null }, { month: "2026-03", revenue: 51000, refunds: 0 }] },
  "a chart, and a table with more in it": { invoices: [{ customer: "Harbour", total_usd: 1240, due: "2026-07-04", paid: false }, { customer: "Fern", total_usd: 865, due: "2026-07-11", paid: true }] },
  "figures, a record and a list": { visits: 812, order: { status: "shipped", weight_kg: 4 }, steps: [{ task: "Pack", done: true }, { task: "Send", done: false }] },
  "one figure": { open_tickets: 7341 },
  "events": { releases: [{ title: "First", date: "2026-01-04" }, { title: "Second", date: "2026-03-09" }] },
  "nested rows": { edges: [{ node: { title: "Night driver", stats: { applied: 341 } } }, { node: { title: "Baker", stats: { applied: 122 } } }] },
};

/** Every plain value in a result, but not the words a unit or a currency sign already says. */
const values = (v: unknown, key = ""): string[] => (typeof v === "object" && v !== null ? Object.entries(v).flatMap(([k, inner]) => values(inner, k)) : key === "currency" ? [] : [String(v)]);

it.each(Object.entries(RESULTS))("whichever components are connected, nothing is lost: %s", (_, result) => {
  const { data, descriptors } = readResult(result);
  for (let set = 0; set < 1 << types.length; set++) {
    const some = Object.fromEntries(types.filter((_, i) => set & (1 << i)).map((t) => [t, all[t]]));
    const Answer = createAnswer({ components: { Table, ...some } });
    const html = renderToString(<Answer message="" data={data} descriptors={descriptors} />);
    const missing = values(result).filter((v) => !html.includes(v));
    expect({ connected: Object.keys(some), missing }).toEqual({ connected: Object.keys(some), missing: [] });
  }
});
