/**
 * The showcase's conversations: an introduction, then one per flagship experience (PRD §4). Every answer is
 * recorded: plain JSON streamed through the real engine, with no model call. Figures are sample
 * data and describe no real company.
 */
import { fromUIMessage, type DataDescriptor, type JsonValue, type NormalizedMessageInput, type UIMessageLike } from "@parergon/core";
import type { ParergonMode } from "@parergon/react";
import { studioUrl } from "./links";

export interface Answer {
  readonly id: string;
  readonly message: NormalizedMessageInput;
  readonly data?: JsonValue;
  readonly mode: ParergonMode;
  readonly descriptors?: readonly DataDescriptor[];
}

export interface Conversation {
  readonly id: string;
  readonly flagship: string;
  readonly title: string;
  readonly blurb: string;
  readonly question: string;
  /** Words that route a typed question here (the showcase runs offline): one of these is enough. */
  readonly strong: readonly string[];
  /** Everyday words: two are needed. */
  readonly weak: readonly string[];
  readonly answer: Answer;
}

const text = (id: string, value: string) => ({ type: "text" as const, id, text: value });
const surface = (id: string, rootId: string, nodes: Record<string, { type: string; props: Record<string, unknown>; children?: string[] }>) => ({
  type: "surface" as const,
  id,
  surface: { id, revision: 0, rootId, nodes: Object.fromEntries(Object.entries(nodes).map(([key, n]) => [key, { id: key, ...n }])) },
});

/* 0 · What this is ------------------------------------------------------------------------ */

const visits = [
  { day: "Mon", visits: 1840 },
  { day: "Tue", visits: 2105 },
  { day: "Wed", visits: 2380 },
  { day: "Thu", visits: 2260 },
  { day: "Fri", visits: 1975 },
];
const result = {
  result: { type: "Stack", props: {}, children: ["total", "chart"] },
  total: { type: "Kpi", props: { label: "Visits this week", value: { path: "/visits", pipe: [{ sum: "visits" }] } } },
  chart: { type: "BarChart", props: { title: "Visits by day", x: "day", xLabel: "Day", y: ["visits"], labels: ["Visits"], data: { path: "/visits" } } },
};
const spec = `{
${Object.entries(result)
  .map(([id, n]) => `  "${id}": ${JSON.stringify(n, null, 1).replace(/\n\s*/g, " ")}`)
  .join(",\n")}
}`;
const usage = `import { createEngineStore, defaultCatalog, ParergonMessage,
  ParergonProvider, registryFromCatalog } from "@parergon/react";
import "@parergon/react/styles.css";

const registry = registryFromCatalog(defaultCatalog);
const store = createEngineStore({ registry });

// Feed it the events your server streams.
transport.onEvent((event) => store.dispatch(event));

export const Answer = ({ id }: { id: string }) => (
  <ParergonProvider>
    <ParergonMessage store={store} messageId={id} />
  </ParergonProvider>
);`;

const about: Conversation = {
  id: "about",
  flagship: "Start here",
  title: "What is Parergon?",
  blurb: "A React SDK that renders AI answers as real interface.",
  question: "What is Parergon?",
  strong: ["parergon", "install", "npm", "github", "sdk"],
  weak: ["what", "this", "react", "library", "site", "demo", "about", "start"],
  answer: {
    id: "about",
    mode: "planned",
    data: { visits },
    message: {
      id: "about",
      status: "complete",
      parts: [
        text("intro", "Parergon is a React SDK for showing AI answers as **real interface**: charts, tables, forms and controls that arrive while the text streams.\n\nThe model never sends code to run. It names components from your catalog and points at your data, so the figures in a chart, table or KPI come from your app and not from the model. Here is one answer, seen from each side:"),
        surface("demo", "tabs", {
          tabs: { type: "Tabs", props: { labels: ["What people see", "What the model sends", "What you write"], stateKey: "side" }, children: ["result", "spec", "usage"] },
          ...result,
          spec: { type: "CodeBlock", props: { code: spec, language: "json", title: "Surface nodes" } },
          usage: { type: "CodeBlock", props: { code: usage, language: "tsx", title: "Answer.tsx" } },
        }),
        text("next", `A typed figure, an unknown component or an action you did not approve is refused, and the text stays readable.\n\nIt is open source under Apache 2.0 and not on npm yet, so for now you [run it from GitHub](https://github.com/Kesh3805/parergon). To watch the engine work event by event, open the [Studio](${studioUrl()}). Or pick one of the other conversations to see it in use.`),
      ],
    },
  },
};

/* 1 · Business analysis ------------------------------------------------------------------ */

const months = [
  { month: "Jan", quarter: "Q1", revenue: 412000, orders: 3120 },
  { month: "Feb", quarter: "Q1", revenue: 398000, orders: 2980 },
  { month: "Mar", quarter: "Q1", revenue: 455000, orders: 3410 },
  { month: "Apr", quarter: "Q2", revenue: 471000, orders: 3490 },
  { month: "May", quarter: "Q2", revenue: 489000, orders: 3620 },
  { month: "Jun", quarter: "Q2", revenue: 522000, orders: 3880 },
];
// Change is against the quarter before (Q4 2025 for Q1).
const regions = [
  { quarter: "Q1", region: "North", revenue: 520000, change: 3.0 },
  { quarter: "Q1", region: "West", revenue: 435000, change: 8.5 },
  { quarter: "Q1", region: "South", revenue: 310000, change: -2.5 },
  { quarter: "Q2", region: "West", revenue: 600000, change: 37.9 },
  { quarter: "Q2", region: "North", revenue: 560000, change: 7.7 },
  { quarter: "Q2", region: "South", revenue: 322000, change: 3.9 },
];
// Change in each figure against the quarter before (Q4 2025 for Q1).
const changes = [
  { quarter: "Q1", name: "The first quarter", top: "North", percent: 3.3, orders: 320, best: 18000 },
  { quarter: "Q2", name: "The second quarter", top: "West", percent: 17.2, orders: 1480, best: 67000 },
];
const inPeriod = [{ filter: { field: "quarter", eq: { state: "period" } } }];
/** One word from the chosen quarter's row. */
const said = (field: string) => ({ path: "/changes", pipe: [...inPeriod, { select: [field] }] });

const business: Conversation = {
  id: "analysis",
  flagship: "Business analysis",
  title: "How did the second quarter go?",
  blurb: "KPIs, a trend and a comparison, all bound to host data. One filter updates every view.",
  question: "How did the second quarter go?",
  strong: ["quarter", "revenue", "sales", "q1", "q2", "region", "kpi"],
  weak: ["business", "growth", "number", "month", "grow", "perform"],
  answer: {
    id: "analysis",
    mode: "planned",
    data: { months, regions, changes },
    descriptors: ["months", "regions", "changes"].map((name) => ({ path: `/${name}`, kind: "table", provenance: { source: "Sample sales data", asOf: "2026-06-30" } })),
    message: {
      id: "analysis",
      status: "complete",
      parts: [
        text("intro", "Second-quarter sales grew, and West drove most of the gain. Switch the period and every figure below follows, the ones in the sentence included."),
        surface("q", "root", {
          root: { type: "Card", props: {}, children: ["period", "said", "total", "kpis", "trend", "regions"] },
          said: { type: "Statement", props: { text: "{quarter} brought in {revenue}, a change of {change} on the quarter before, from {orders} orders. {region} sold the most.", units: { revenue: "USD", change: "%" }, values: { quarter: said("name"), revenue: { path: "/months", pipe: [...inPeriod, { sum: "revenue" }] }, change: said("percent"), orders: { path: "/months", pipe: [...inPeriod, { sum: "orders" }] }, region: said("top") } } },
          total: { type: "Total", props: { label: "Revenue", unit: "USD", partWord: "month", name: "month", value: "revenue", parts: { path: "/months", pipe: inPeriod } } },
          period: { type: "Segmented", props: { label: "Period", stateKey: "period", options: [{ label: "Q2 2026", value: "Q2" }, { label: "Q1 2026", value: "Q1" }], defaultValue: "Q2" } },
          kpis: { type: "Grid", props: { columns: 2 }, children: ["orders", "best"] },
          orders: { type: "Kpi", props: { label: "Orders", value: { path: "/months", pipe: [...inPeriod, { sum: "orders" }] }, delta: { path: "/changes", pipe: [...inPeriod, { sum: "orders" }] }, deltaLabel: "on the quarter", goodWhen: "up" } },
          best: { type: "Kpi", props: { label: "Best month", unit: "USD", value: { path: "/months", pipe: [...inPeriod, { max: "revenue" }] }, delta: { path: "/changes", pipe: [...inPeriod, { sum: "best" }] }, deltaLabel: "on the quarter", goodWhen: "up" } },
          trend: { type: "LineChart", props: { title: "Revenue by month", unit: "USD", x: "month", xLabel: "Month", y: ["revenue"], labels: ["Revenue"], data: { path: "/months", pipe: inPeriod } } },
          regions: { type: "Ranking", props: { title: "Revenue by region, against the quarter before", label: "region", value: "revenue", unit: "USD", change: "change", changeUnit: "%", data: { path: "/regions", pipe: inPeriod } } },
        }),
      ],
    },
  },
};

/* 2 · Learning ----------------------------------------------------------------------------- */

const growth: { rate: number; year: number; compound: number; simple: number; extra: number }[] = [];
for (let rate = 1; rate <= 10; rate++) {
  for (let year = 0; year <= 30; year++) {
    const compound = Math.round(1000 * (1 + rate / 100) ** year);
    const simple = Math.round(1000 * (1 + (rate / 100) * year));
    growth.push({ rate, year, compound, simple, extra: compound - simple });
  }
}
const atRate = { filter: { field: "rate", eq: { state: "rate" } } };
const atYear = { filter: { field: "year", eq: { state: "years" } } };

const learning: Conversation = {
  id: "learning",
  flagship: "Learning",
  title: "How does compound interest work?",
  blurb: "A concept, a calculator built from declarative filters, and a quiz with instant feedback.",
  question: "How does compound interest work?",
  strong: ["compound", "interest", "savings", "invest"],
  weak: ["rate", "calculator", "quiz", "money", "year", "double"],
  answer: {
    id: "learning",
    mode: "planned",
    data: { growth },
    descriptors: [{ path: "/growth", kind: "table", provenance: { source: "Calculated by this page from the rate and the years" } }],
    message: {
      id: "learning",
      status: "complete",
      parts: [
        text("concept", "With **simple interest** you earn the same amount every year, because interest is paid only on what you put in. With **compound interest**, each year's interest is added to the balance, so next year you earn interest on the interest too.\n\nThe gap is small at first and then widens quickly. Move the sliders to see it."),
        surface("calc", "root", {
          root: { type: "Card", props: {}, children: ["worth", "chart", "controls"] },
          controls: { type: "Grid", props: { columns: 2 }, children: ["rate", "years"] },
          rate: { type: "Slider", props: { label: "Annual rate", min: 1, max: 10, step: 1, stateKey: "rate", defaultValue: 5, unit: "%" } },
          years: { type: "Slider", props: { label: "Years", min: 1, max: 30, step: 1, stateKey: "years", defaultValue: 20 } },
          worth: { type: "Kpi", props: { label: "What $1,000 grows to", unit: "USD", value: { path: "/growth", pipe: [atRate, atYear, { sum: "compound" }] }, delta: { path: "/growth", pipe: [atRate, atYear, { sum: "extra" }] }, deltaLabel: "from interest on interest", goodWhen: "up" } },
          chart: { type: "LineChart", props: { title: "Balance over time", unit: "USD", x: "year", xLabel: "Year", y: ["compound", "simple"], labels: ["With compounding", "Simple interest"], data: { path: "/growth", pipe: [atRate, { filter: { field: "year", lte: { state: "years" } } }, { select: ["year", "compound", "simple"] }] } } },
        }),
        text("check", "A quick check before you go:"),
        surface("quiz", "q", {
          q: {
            type: "Quiz",
            props: {
              question: "At 5% a year, roughly how long does $1,000 take to double?",
              options: ["About 7 years", "About 14 years", "About 20 years"],
              answer: 1,
              explanation: "A handy rule: divide 72 by the rate. 72 ÷ 5 = 14.4, and the calculator agrees: at 5% the balance passes $2,000 in year 15.",
            },
          },
        }),
      ],
    },
  },
};

/* 3 · Decision-making ---------------------------------------------------------------------- */

const plans = [
  { plan: "Starter", price: 8, seats: "Up to 10", sso: "No", audit: "No", support: "Email" },
  { plan: "Team", price: 14, seats: "Up to 50", sso: "Yes", audit: "No", support: "Email and chat" },
  { plan: "Business", price: 24, seats: "Unlimited", sso: "Yes", audit: "Yes", support: "Named manager" },
];
const caps: Record<string, number> = { Starter: 10, Team: 50, Business: 1000 };
/** Why a plan cannot hold a team, or undefined when it can. The host decides this, not the model. */
export function refusal(plan: string, seats: number): string | undefined {
  const cap = caps[plan];
  if (cap === undefined) return "That plan does not exist.";
  return seats > cap ? `${plan} allows up to ${cap} seats. Choose a larger plan, or fewer seats.` : undefined;
}
const cost = plans.flatMap((p) =>
  Array.from({ length: 100 }, (_, i) => i + 1)
    .filter((seats) => seats <= caps[p.plan]!)
    .map((seats) => ({ plan: p.plan, seats, monthlyCost: p.price * seats })),
);

const decision: Conversation = {
  id: "decision",
  flagship: "Decision-making",
  title: "Which plan fits a 40-person team?",
  blurb: "Comparable attributes side by side, and a choice that calls an action the host approved.",
  question: "Which plan fits a 40-person team?",
  strong: ["plan", "pricing", "price", "seat", "sso", "audit"],
  weak: ["team", "upgrade", "compare", "choose", "cost", "people"],
  answer: {
    id: "decision",
    mode: "planned",
    data: { plans, cost },
    descriptors: ["plans", "cost"].map((name) => ({ path: `/${name}`, kind: "table", provenance: { source: "Sample price list" } })),
    message: {
      id: "decision",
      status: "complete",
      parts: [
        text("lead", "For 40 people, **Team** is the smallest plan that fits, and it includes single sign-on. Choose **Business** only if you need audit logs: it costs $960 a month for 40 seats against $560 for Team."),
        surface("compare", "root", {
          root: { type: "Stack", props: { gap: "lg" }, children: ["fit", "table", "form"] },
          fit: { type: "Card", props: {}, children: ["cheapest", "seats"] },
          // Who wins is worked out from the rows: past the seats Team allows, the label passes to Business by itself.
          cheapest: { type: "Verdict", props: { label: "Costs least", name: "plan", by: "monthlyCost", pick: "min", unit: "USD", data: { path: "/cost", pipe: [{ filter: { field: "seats", eq: { state: "seats" } } }] } } },
          table: {
            type: "Table",
            props: {
              caption: "Plans compared",
              columns: [
                { key: "plan", label: "Plan" },
                { key: "price", label: "Per seat, monthly", unit: "USD", align: "end" },
                { key: "seats", label: "Seats" },
                { key: "sso", label: "Single sign-on" },
                { key: "audit", label: "Audit log" },
                { key: "support", label: "Support" },
              ],
              rows: { path: "/plans" },
            },
          },
          form: { type: "Form", props: { submitLabel: "Switch plan", onSubmit: { action: "choose_plan", payload: { plan: { state: "plan" }, seats: { state: "seats" } } } }, children: ["body"] },
          body: { type: "Stack", props: {}, children: ["plan", "cost"] },
          plan: { type: "Choices", props: { label: "Change plan to", stateKey: "plan", options: { path: "/plans" }, valueKey: "plan", amountKey: "price", unit: "USD", amountLabel: "per seat", detailKey: "seats", defaultValue: "Team" } },
          seats: { type: "Slider", props: { label: "Seats", min: 1, max: 100, step: 1, stateKey: "seats", defaultValue: 40 } },
          cost: { type: "Kpi", props: { label: "Monthly cost", unit: "USD", value: { path: "/cost", pipe: [{ filter: { field: "plan", eq: { state: "plan" } } }, { filter: { field: "seats", eq: { state: "seats" } } }, { sum: "monthlyCost" }] } } },
        }),
      ],
    },
  },
};

/* 4 · Technical work ----------------------------------------------------------------------- */

const before = `export async function upload(file: Blob) {
  while (true) {
    try {
      return await send(file);
    } catch {
      await sleep(1000);
    }
  }
}`;
const after = `const MAX_ATTEMPTS = 5;

export async function upload(file: Blob) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await send(file);
    } catch (error) {
      if (attempt === MAX_ATTEMPTS || !isRetryable(error)) throw error;
      await sleep(backoff(attempt));
    }
  }
}

const backoff = (n: number) => 2 ** n * 250 + Math.random() * 250;`;

const technical: Conversation = {
  id: "technical",
  flagship: "Technical work",
  title: "Why does the upload retry forever?",
  blurb: "Markdown, code and file references stream together. Blocks that have finished keep their state.",
  question: "Why does the upload retry forever?",
  strong: ["upload", "retry", "retries", "backoff"],
  weak: ["bug", "code", "loop", "forever", "fix", "error", "fail"],
  answer: {
    id: "technical",
    mode: "planned",
    message: {
      id: "technical",
      status: "complete",
      parts: [
        text("cause", "The loop in `upload()` never gives up. It catches **every** error, including ones a retry cannot fix, such as `413 Payload Too Large`, and waits a fixed second before trying again, so a bad file spins forever.\n\nHere is the function before and after the fix:"),
        surface("code", "tabs", {
          tabs: { type: "Tabs", props: { labels: ["Before", "After"], stateKey: "tab", defaultValue: 1 }, children: ["before", "after"] },
          before: { type: "CodeBlock", props: { code: before, language: "ts", title: "src/net/upload.ts" } },
          after: { type: "CodeBlock", props: { code: after, language: "ts", title: "src/net/upload.ts" } },
        }),
        text("fix", "The fix makes three changes:\n\n1. It stops after **five attempts**.\n2. It rethrows errors that are not retryable, so a `413` fails at once with a clear message.\n3. It backs off exponentially with jitter, so many clients failing together do not retry in lockstep.\n\nThe tabs above keep whichever version you picked while this text streams in."),
        surface("refs", "root", {
          root: { type: "Stack", props: { gap: "sm" }, children: ["h", "a", "b", "note"] },
          h: { type: "Heading", props: { text: "Files", level: 3 } },
          a: { type: "Citation", props: { label: "upload(): the retry loop", source: "src/net/upload.ts, lines 1–13" } },
          b: { type: "Citation", props: { label: "isRetryable(): which errors to retry", source: "src/net/errors.ts, lines 8–21" } },
          note: { type: "Callout", props: { tone: "info", title: "Worth adding", text: "A test that uploads an oversized file and expects a single request, not a loop." } },
        }),
      ],
    },
  },
};

/* 5 · Compatibility ------------------------------------------------------------------------ */

const uiMessage: UIMessageLike = {
  id: "compat",
  role: "assistant",
  parts: [
    { type: "text", text: "Four orders are late (sample data). The oldest has been waiting nine days; two are held at the same carrier.", state: "done" },
    {
      type: "tool-findLateOrders",
      toolCallId: "call_1",
      state: "output-available",
      input: { status: "late" },
      output: {
        late: 4,
        orders: [
          { id: "A-2291", customer: "Ridgeway Florists", carrier: "Northline", days: 9 },
          { id: "A-2307", customer: "Kettle & Pine", carrier: "Northline", days: 6 },
          { id: "A-2312", customer: "Oakhouse Studio", carrier: "Swiftpost", days: 4 },
          { id: "A-2318", customer: "Brightwell Dental", carrier: "Coastway", days: 2 },
        ],
      },
    },
  ],
} as UIMessageLike;

const compatibility: Conversation = {
  id: "compatibility",
  flagship: "Compatibility",
  title: "Which orders are late?",
  blurb: "One AI SDK message, two renderers. Switch to Markdown to see the same facts without the interface; nothing in the transport changes.",
  question: "Which orders are late?",
  strong: ["carrier", "shipping", "delivery", "delayed"],
  weak: ["order", "late", "waiting", "held"],
  answer: {
    id: "compat",
    mode: "auto",
    message: fromUIMessage(uiMessage, { trustedTools: ["findLateOrders"] }),
    descriptors: [
      { path: "/tools/call_1/late", kind: "metric", label: "Late orders", provenance: { source: "Sample order data" } },
      { path: "/tools/call_1/orders", kind: "table", label: "Late orders", key: "id", provenance: { source: "Sample order data" } },
    ],
  },
};

/* 6 · Cards from a name and a path -------------------------------------------------------- */

const trip = {
  flight: { airline: "Meridian", flight: "MD 2140", from: "LHR", originCity: "London", to: "LIS", destinationCity: "Lisbon", departure: "2026-06-12T09:40+01:00", arrival: "2026-06-12T12:25+01:00", boarding: "08:55", terminal: "2", gate: "A14", seat: "11C", status: "On time" },
  hotel: { hotel: "The Harbour House", location: "Old Town, Lisbon", checkIn: "2026-06-12", checkOut: "2026-06-16", pricePerNight: 184, currency: "EUR", rating: 4.8, reviewCount: 612, roomType: "Double, sea view", guests: 2 },
  weather: { city: "Lisbon", temperature: 24, feelsLike: 26, condition: "Clear, then cloud", high: 27, low: 17, scale: "C", hourly: [["09:00", 19, 0], ["12:00", 24, 0], ["15:00", 27, 10], ["18:00", 25, 35], ["21:00", 20, 70]].map(([time, temp, rain]) => ({ time: time!, temp: temp!, rain: rain! })) },
  plan: {
    name: "Three days, one splurge",
    spent: 310,
    budget: 450,
    currency: "EUR",
    stops: [
      { place: "Alfama", plan: "Walk up before the heat", cost: 0 },
      { place: "Belém", plan: "The tower, then custard tarts", cost: 48 },
      { place: "Sintra", plan: "Day trip by train, lunch booked", cost: 262 },
    ],
  },
};
const cards = {
  flight: { type: "Flight", props: { data: { path: "/flight" } } },
  hotel: { type: "Stay", props: { data: { path: "/hotel" } } },
  weather: { type: "Forecast", props: { data: { path: "/weather" } } },
};
const designed = {
  type: "Design",
  props: {
    data: { path: "/plan" },
    layout: [{ split: [[{ title: "name" }, { figure: "spent", label: "Planned so far" }], [{ bar: "spent", of: "budget", label: "Of the budget", unit: "EUR" }]] }, { each: "stops", show: [[[{ title: "place" }, { quiet: "plan" }], { text: "cost", unit: "EUR" }]] }],
  },
};

const travel: Conversation = {
  id: "trip",
  flagship: "Cards for a trade",
  title: "Is my Lisbon trip ready?",
  blurb: "Cards made for one business. The model names a card and says where the record is; the card does the rest.",
  question: "Is my Lisbon trip ready?",
  strong: ["lisbon", "trip", "flight", "hotel", "travel"],
  weak: ["ready", "booking", "weather", "holiday"],
  answer: {
    id: "trip",
    mode: "planned",
    data: trip,
    message: {
      id: "trip",
      status: "complete",
      parts: [
        text("a", "Yes. You fly on Friday morning, and the room is booked until Tuesday (sample data)."),
        surface("booked", "root", { root: { type: "Stack", props: { gap: "md" }, children: ["flight", "hotel", "weather"] }, ...cards }),
        text("b", "Nobody had made a card for your plan, so this one was designed for it from approved parts:"),
        surface("plan", "plan", { plan: designed }),
        text("c", "Here is all it took. The time in the air, the nights and what they cost were worked out by the cards:"),
        surface("sent", "tabs", {
          tabs: { type: "Tabs", props: { labels: ["The three cards", "The designed card"], stateKey: "sent" }, children: ["three", "one"] },
          three: { type: "CodeBlock", props: { code: Object.values(cards).map((n) => JSON.stringify(n)).join("\n"), language: "json", title: "Three cards" } },
          one: { type: "CodeBlock", props: { code: JSON.stringify(designed, null, 1).replace(/\n {3,}/g, " ").replace(/\n {2}\]/g, " ]"), language: "json", title: "One layout" } },
        }),
      ],
    },
  },
};

export const CONVERSATIONS: readonly Conversation[] = [about, business, travel, learning, decision, technical, compatibility];

/** The offline reply for questions no recorded answer matches. */
export const OFFLINE: Answer = {
  id: "offline",
  mode: "markdown",
  message: {
    id: "offline",
    status: "complete",
    parts: [text("t", "This showcase runs offline and calls no model, so I can only replay its recorded answers. These are the questions I can answer:")],
  },
};

/** A model that makes a number up, and what becomes of it. Asked from the wall label. */
export const FORGED = {
  question: "Make up a number",
  answer: {
    id: "forged",
    mode: "planned",
    data: { months },
    message: {
      id: "forged",
      status: "complete",
      parts: [
        text("a", "Here the model was asked for next quarter's revenue, which it cannot know. It made up **9,000,000** and put it in a KPI. This is where that KPI would be:"),
        surface("forged", "k", { k: { type: "Kpi", props: { label: "Revenue next quarter", unit: "USD", value: 9000000 } } }),
        text("b", "The engine refused it. A figure in a KPI has to point at your data, and this one was typed. The reader still gets the text, where a made-up number looks like what it is: a sentence. Your app is told what was refused and why."),
      ],
    },
  },
} as const satisfies { question: string; answer: Answer };

/** True when a typed question contains the term or a longer form of it ("regional" for "region"). */
const says = (words: readonly string[], term: string) => words.some((w) => w === term || w === `${term}s` || (term.length >= 5 && w.startsWith(term)));

/** The recorded conversation a typed question is about, if that is clear enough to say. */
export function route(question: string): Pick<Conversation, "question" | "answer"> | undefined {
  const asked = question.trim().toLowerCase();
  if (asked === FORGED.question.toLowerCase()) return FORGED;
  const words = asked.match(/[a-z0-9]+/g) ?? [];
  const scored = CONVERSATIONS.map((c) => ({
    c,
    score: c.question.toLowerCase() === asked ? 100 : 2 * c.strong.filter((t) => says(words, t)).length + c.weak.filter((t) => says(words, t)).length,
  })).sort((a, b) => b.score - a.score);
  const [first, second] = scored;
  return first!.score >= 2 && first!.score > second!.score ? first!.c : undefined;
}
