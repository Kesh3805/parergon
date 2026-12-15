/**
 * The showcase's five conversations, one per flagship experience (PRD §4). Every answer is
 * recorded: plain JSON streamed through the real engine, with no model call. Figures are sample
 * data and describe no real company.
 */
import { fromUIMessage, type DataDescriptor, type JsonValue, type NormalizedMessageInput, type UIMessageLike } from "@parergon/core";
import type { ParergonMode } from "@parergon/react";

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
  /** Words that route a typed question here (the showcase runs offline). */
  readonly keywords: readonly string[];
  readonly answer: Answer;
}

const text = (id: string, value: string) => ({ type: "text" as const, id, text: value });
const surface = (id: string, rootId: string, nodes: Record<string, { type: string; props: Record<string, unknown>; children?: string[] }>) => ({
  type: "surface" as const,
  id,
  surface: { id, revision: 0, rootId, nodes: Object.fromEntries(Object.entries(nodes).map(([key, n]) => [key, { id: key, ...n }])) },
});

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
const inPeriod = [{ filter: { field: "quarter", eq: { state: "period" } } }];

const business: Conversation = {
  id: "analysis",
  flagship: "Business analysis",
  title: "How did the second quarter go?",
  blurb: "KPIs, a trend and a comparison, all bound to host data. One filter updates every view.",
  question: "How did the second quarter go?",
  keywords: ["quarter", "revenue", "sales", "q1", "q2", "region", "kpi", "business", "growth", "orders"],
  answer: {
    id: "analysis",
    mode: "planned",
    data: { months, regions },
    message: {
      id: "analysis",
      status: "complete",
      parts: [
        text("intro", "Second-quarter revenue was **$1.48M**, up 17% on the first quarter. West drove most of the gain, up 38%, while South was nearly flat. Switch the period to compare the two quarters; every figure below follows it."),
        surface("q", "root", {
          root: { type: "Stack", props: { gap: "lg" }, children: ["period", "kpis", "trend", "table"] },
          period: { type: "Select", props: { label: "Period", stateKey: "period", options: [{ label: "Q2 2026", value: "Q2" }, { label: "Q1 2026", value: "Q1" }], defaultValue: "Q2" } },
          kpis: { type: "Grid", props: { columns: 3 }, children: ["rev", "orders", "best"] },
          rev: { type: "Kpi", props: { label: "Revenue", unit: "USD", value: { path: "/months", pipe: [...inPeriod, { sum: "revenue" }] } } },
          orders: { type: "Kpi", props: { label: "Orders", value: { path: "/months", pipe: [...inPeriod, { sum: "orders" }] } } },
          best: { type: "Kpi", props: { label: "Best month", unit: "USD", value: { path: "/months", pipe: [...inPeriod, { max: "revenue" }] } } },
          trend: { type: "LineChart", props: { title: "Revenue by month", unit: "USD", x: "month", xLabel: "Month", y: ["revenue"], labels: ["Revenue"], data: { path: "/months", pipe: inPeriod } } },
          table: {
            type: "Table",
            props: {
              caption: "Revenue by region",
              columns: [
                { key: "region", label: "Region" },
                { key: "revenue", label: "Revenue", unit: "USD", align: "end" },
                { key: "change", label: "vs. previous quarter", unit: "%", align: "end" },
              ],
              rows: { path: "/regions", pipe: [...inPeriod, { sort: { field: "revenue", dir: "desc" } }] },
            },
          },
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
  keywords: ["compound", "interest", "learn", "explain", "calculator", "quiz", "saving", "savings", "invest", "rate"],
  answer: {
    id: "learning",
    mode: "planned",
    data: { growth },
    message: {
      id: "learning",
      status: "complete",
      parts: [
        text("concept", "With **simple interest** you earn the same amount every year, because interest is paid only on what you put in. With **compound interest**, each year's interest is added to the balance, so next year you earn interest on the interest too.\n\nThe gap is small at first and then widens quickly. Move the sliders to see it."),
        surface("calc", "root", {
          root: { type: "Stack", props: { gap: "lg" }, children: ["controls", "kpis", "chart"] },
          controls: { type: "Grid", props: { columns: 2 }, children: ["rate", "years"] },
          rate: { type: "Slider", props: { label: "Annual rate", min: 1, max: 10, step: 1, stateKey: "rate", defaultValue: 5, unit: "%" } },
          years: { type: "Slider", props: { label: "Years", min: 1, max: 30, step: 1, stateKey: "years", defaultValue: 20 } },
          kpis: { type: "Grid", props: { columns: 3 }, children: ["c", "s", "x"] },
          c: { type: "Kpi", props: { label: "$1,000 with compounding", unit: "USD", value: { path: "/growth", pipe: [atRate, atYear, { sum: "compound" }] } } },
          s: { type: "Kpi", props: { label: "Simple interest", unit: "USD", value: { path: "/growth", pipe: [atRate, atYear, { sum: "simple" }] } } },
          x: { type: "Kpi", props: { label: "Interest on interest", unit: "USD", value: { path: "/growth", pipe: [atRate, atYear, { sum: "extra" }] } } },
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
              explanation: "A handy rule: divide 72 by the rate. 72 ÷ 5 ≈ 14.4, and the calculator agrees: at 5% the balance passes $2,000 in year 15.",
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
const cost = plans.flatMap((p) =>
  Array.from({ length: 20 }, (_, i) => (i + 1) * 5)
    .filter((seats) => seats <= caps[p.plan]!)
    .map((seats) => ({ plan: p.plan, seats, monthly: p.price * seats })),
);

const decision: Conversation = {
  id: "decision",
  flagship: "Decision-making",
  title: "Which plan fits a 40-person team?",
  blurb: "Comparable attributes side by side, and a choice that calls an action the host approved.",
  question: "Which plan fits a 40-person team?",
  keywords: ["plan", "plans", "pricing", "price", "seats", "team", "upgrade", "compare", "choose", "sso", "audit"],
  answer: {
    id: "decision",
    mode: "planned",
    data: { plans, cost },
    message: {
      id: "decision",
      status: "complete",
      parts: [
        text("lead", "For 40 people, **Team** is the smallest plan that fits, and it includes single sign-on. Choose **Business** only if you need audit logs: it costs $960 a month for 40 seats against $560 for Team."),
        surface("compare", "root", {
          root: { type: "Stack", props: { gap: "lg" }, children: ["table", "form", "cost"] },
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
          form: { type: "Form", props: { title: "Change plan", submitLabel: "Switch plan", onSubmit: { action: "choose_plan", payload: { plan: { state: "plan" }, seats: { state: "seats" } } } }, children: ["fields"] },
          fields: { type: "Row", props: {}, children: ["plan", "seats"] },
          plan: { type: "Select", props: { label: "Plan", stateKey: "plan", options: ["Starter", "Team", "Business"], defaultValue: "Team" } },
          seats: { type: "Slider", props: { label: "Seats", min: 5, max: 100, step: 5, stateKey: "seats", defaultValue: 40 } },
          cost: { type: "Kpi", props: { label: "Monthly cost", unit: "USD", value: { path: "/cost", pipe: [{ filter: { field: "plan", eq: { state: "plan" } } }, { filter: { field: "seats", eq: { state: "seats" } } }, { sum: "monthly" }] } } },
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
  keywords: ["upload", "retry", "bug", "code", "loop", "forever", "fix", "error", "backoff", "technical"],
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
  blurb: "The same AI SDK message, rendered as plain Markdown or with structured tool results. Nothing in the transport changes.",
  question: "Which orders are late?",
  keywords: ["order", "orders", "late", "shipping", "carrier", "delivery", "delayed", "markdown", "compatibility", "sdk"],
  answer: {
    id: "compat",
    mode: "auto",
    message: fromUIMessage(uiMessage, { trustedTools: ["findLateOrders"] }),
    descriptors: [
      { path: "/tools/call_1/late", kind: "metric", label: "Late orders" },
      { path: "/tools/call_1/orders", kind: "table", label: "Late orders", key: "id" },
    ],
  },
};

export const CONVERSATIONS: readonly Conversation[] = [business, learning, decision, technical, compatibility];

/** The offline reply for questions no recorded answer matches. */
export const OFFLINE: Answer = {
  id: "offline",
  mode: "markdown",
  message: {
    id: "offline",
    status: "complete",
    parts: [text("t", "This showcase runs offline and calls no model, so it can only replay its five recorded answers. Try asking about **revenue**, **compound interest**, **plans**, the **upload bug** or **late orders**.")],
  },
};

export function route(question: string): Answer {
  const words = question.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  let best: Conversation | undefined;
  let score = 0;
  for (const c of CONVERSATIONS) {
    const s = words.filter((w) => c.keywords.includes(w)).length;
    if (s > score) [best, score] = [c, s];
  }
  return best?.answer ?? OFFLINE;
}
