/**
 * Studio examples. All figures are sample data, labelled as such on the sheet; none describe a
 * real company. Each example is plain JSON, editable in the Studio.
 */
import type { DataDescriptor, JsonValue, NormalizedMessageInput, StreamEvent, UIMessageLike } from "@parergon/core";
import type { ParergonMode } from "@parergon/react";

interface Base {
  readonly id: string;
  readonly group: "Text" | "Automatic" | "Planned" | "Streaming" | "Safety" | "Adapters";
  readonly title: string;
  readonly summary: string;
  /** What the user asks in the chat to get this answer. */
  readonly prompt: string;
  /** Words that route a typed question to this recorded answer (the Studio runs offline). */
  readonly keywords: readonly string[];
}

export interface MessageExample extends Base {
  readonly kind: "message";
  readonly payload: { readonly message: string | NormalizedMessageInput; readonly data?: JsonValue; readonly descriptors?: readonly DataDescriptor[]; readonly mode?: ParergonMode };
  readonly actions?: readonly string[];
}

export interface StreamExample extends Base {
  readonly kind: "stream";
  readonly payload: { readonly events: readonly StreamEvent[] };
}

export interface AiSdkExample extends Base {
  readonly kind: "ai-sdk";
  readonly payload: { readonly uiMessage: UIMessageLike; readonly trustedTools: readonly string[]; readonly descriptors: readonly DataDescriptor[] };
}

export type Example = MessageExample | StreamExample | AiSdkExample;

const monthly = [
  { month: "2026-01", revenue: 182000, region: "North" },
  { month: "2026-02", revenue: 175500, region: "North" },
  { month: "2026-03", revenue: 201250, region: "North" },
  { month: "2026-01", revenue: 96400, region: "South" },
  { month: "2026-02", revenue: 0, region: "South" },
  { month: "2026-03", revenue: 118900, region: "South" },
];

const env = (messageId: string) => ({ v: 1 as const, messageId, streamId: "studio" });

const releaseSteps = (at: number) => ["Build", "Canary", "Roll out", "Verify"].map((name, i) => ({ name, status: i < at ? "done" : i === at ? "active" : "todo" }));
const refundSteps = (at: number) =>
  [
    { name: "Find the order", note: "FH-20418, three items" },
    { name: "Ask the carrier", note: "Lost on 1 June, confirmed" },
    { name: "Check the refund rules", note: "Lost parcels are refunded in full" },
    { name: "Refund the order" },
  ].map(({ name, note }, i) => ({ name, status: i < at ? "done" : i === at ? (i === 3 ? "needs_approval" : "running") : "todo", ...(i < at && note ? { note } : i === 3 && at === 3 ? { note: "Waits for you" } : {}) }));
const releaseRegions = (requests: readonly number[]) => ["Frankfurt", "Virginia", "Singapore"].map((region, i) => ({ region, requests: requests[i]! * 1000 }));

export const EXAMPLES: readonly Example[] = [
  {
    id: "markdown",
    group: "Text",
    kind: "message",
    title: "Plain answer",
    summary: "Text stays text: Markdown with a table, code and maths, sanitized.",
    prompt: "Why did our build get slower?",
    keywords: ["build","slow","slower","type","check","typescript","compile","markdown","code","math","table"],
    payload: {
      mode: "markdown",
      message:
        "## Why the build got slower\n\nThe regression came from the type checker, not bundling:\n\n| Step | Before | After |\n|---|---:|---:|\n| Type check | 41 s | 63 s |\n| Bundle | 12 s | 12 s |\n\nThe slow path is a deeply nested conditional type:\n\n```ts\ntype Deep<T> = T extends object ? { [K in keyof T]: Deep<T[K]> } : T;\n```\n\nCost grows roughly as $O(n^2)$ in the nesting depth.\n\n- [x] Reproduced locally\n- [ ] Split the type into two passes",
    },
  },
  {
    id: "automatic",
    group: "Automatic",
    kind: "message",
    title: "Revenue overview",
    summary: "Automatic mode: the host describes its data; deterministic rules choose KPIs and a trend chart. No values come from the model.",
    prompt: "How is the quarter going?",
    keywords: ["quarter","overview","kpi","trend","automatic","summary","so far","going"],
    payload: {
      message: "Here is the quarter so far (sample data).",
      data: { total: 774050, orders: 3184, refunds: 0, monthly: [{ month: "2026-01", revenue: 278400 }, { month: "2026-02", revenue: 175500 }, { month: "2026-03", revenue: 320150 }] },
      descriptors: [
        { path: "/total", kind: "metric", label: "Revenue", unit: "USD", provenance: { source: "Sample finance data", asOf: "2026-03-31" } },
        { path: "/orders", kind: "metric", label: "Orders", provenance: { source: "Sample finance data", asOf: "2026-03-31" } },
        { path: "/refunds", kind: "metric", label: "Refunds", unit: "USD", provenance: { source: "Sample finance data", asOf: "2026-03-31" } },
        { path: "/monthly", kind: "series", label: "Monthly revenue", unit: "USD", time: { field: "month", grain: "month" }, measures: ["revenue"], provenance: { source: "Sample finance data", asOf: "2026-03-31" } },
      ],
    },
  },
  {
    id: "planned",
    group: "Planned",
    kind: "message",
    title: "Regional dashboard",
    summary: "Planned mode: a validated spec with one filter driving a KPI, a chart and a table locally, with no model round-trip.",
    prompt: "Show revenue by region",
    keywords: ["revenue","region","dashboard","north","south","filter","chart","monthly"],
    payload: {
      mode: "planned",
      data: { monthly },
      descriptors: [{ path: "/monthly", kind: "table", provenance: { source: "Sample finance data", asOf: "2026-03-31" } }],
      message: {
        id: "planned",
        status: "complete",
        parts: [
          { type: "text", id: "intro", text: "Revenue by region (sample data). Change the region to update every view." },
          {
            type: "surface",
            id: "dash",
            surface: {
              id: "dash",
              revision: 0,
              rootId: "root",
              nodes: {
                root: { id: "root", type: "Stack", props: { gap: "md" }, children: ["card", "table"] },
                card: { id: "card", type: "Card", props: {}, children: ["region", "kpis", "trend"] },
                region: { id: "region", type: "Select", props: { label: "Region", stateKey: "region", options: ["North", "South"], defaultValue: "North" } },
                kpis: { id: "kpis", type: "Grid", props: { columns: 2 }, children: ["sum", "best"] },
                sum: { id: "sum", type: "Kpi", props: { label: "Quarter revenue", unit: "USD", value: { path: "/monthly", pipe: [{ filter: { field: "region", eq: { state: "region" } } }, { sum: "revenue" }] } } },
                best: { id: "best", type: "Kpi", props: { label: "Best month", unit: "USD", value: { path: "/monthly", pipe: [{ filter: { field: "region", eq: { state: "region" } } }, { max: "revenue" }] } } },
                trend: { id: "trend", type: "LineChart", props: { title: "Monthly revenue", unit: "USD", x: "month", y: ["revenue"], data: { path: "/monthly", pipe: [{ filter: { field: "region", eq: { state: "region" } } }] } } },
                table: {
                  id: "table",
                  type: "Table",
                  props: {
                    caption: "Monthly detail",
                    columns: [
                      { key: "month", label: "Month" },
                      { key: "revenue", label: "Revenue", unit: "USD", align: "end" },
                    ],
                    rows: { path: "/monthly", pipe: [{ filter: { field: "region", eq: { state: "region" } } }] },
                  },
                },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: "briefing",
    group: "Planned",
    kind: "message",
    title: "Market and travel briefing",
    summary: "One selection shared by a table, a chart and a KPI, and a trip budget worked out from three controls in a chain of calculations. Every figure is the host's data or the reader's choice.",
    prompt: "Brief me on AMD and NVDA, and budget a trip to Tokyo",
    keywords: ["amd","nvda","ticker","stock","market","briefing","trip","travel","tokyo","budget","hotel","calculation","selection"],
    payload: {
      mode: "planned",
      data: {
        stocks: [
          { ticker: "AMD", price: 142.1, r1y: 18.4 },
          { ticker: "NVDA", price: 131.6, r1y: 64.2 },
        ],
        hotel: { nightly: 18000 },
        trip: { daily: 12000 },
      },
      descriptors: [
        { path: "/stocks", kind: "table", provenance: { source: "Example data, not real quotes", asOf: "2026-12-19" } },
        { path: "/hotel", kind: "record", provenance: { source: "Example data" } },
      ],
      message: {
        id: "briefing",
        status: "complete",
        parts: [
          { type: "text", id: "intro", text: "Two tickers side by side, then a budget for the trip. Pick a row and the chart and the figure follow it." },
          {
            type: "surface",
            id: "briefing",
            surface: {
              id: "briefing",
              revision: 0,
              rootId: "root",
              nodes: {
                root: { id: "root", type: "Stack", props: { gap: "md" }, children: ["market", "trip"] },
                market: { id: "market", type: "Card", props: { title: "Market" }, children: ["sample", "picked", "tickers", "returns"] },
                sample: { id: "sample", type: "Callout", props: { title: "Example data", text: "These prices and returns are illustrative, not real quotes.", tone: "warning" } },
                picked: { id: "picked", type: "Kpi", props: { label: "1-year return, picked ticker", unit: "%", value: { path: "/stocks", pipe: [{ filter: { field: "ticker", eq: { state: "pick" } } }, { sum: "r1y" }] } } },
                tickers: {
                  id: "tickers",
                  type: "Table",
                  props: {
                    caption: "Tickers",
                    rows: { path: "/stocks" },
                    rowKey: "ticker",
                    selectKey: "pick",
                    defaultSelected: "AMD",
                    columns: [
                      { key: "ticker", label: "Ticker" },
                      { key: "price", label: "Price", unit: "USD", align: "end" },
                      { key: "r1y", label: "1Y return", unit: "%", align: "end" },
                    ],
                  },
                },
                returns: { id: "returns", type: "BarChart", props: { title: "1-year return", unit: "%", x: "ticker", xLabel: "Ticker", y: ["r1y"], labels: ["1Y return"], data: { path: "/stocks" }, selectKey: "pick" } },
                trip: { id: "trip", type: "Card", props: { title: "Trip to Tokyo" }, children: ["days", "daily", "hotel", "ground", "stay", "total"] },
                days: { id: "days", type: "Slider", props: { label: "Days", stateKey: "days", min: 1, max: 14, defaultValue: 5, unit: "days" } },
                daily: { id: "daily", type: "Slider", props: { label: "Daily budget", stateKey: "daily", min: 4000, max: 40000, step: 1000, defaultValue: { path: "/trip/daily" }, unit: "JPY" } },
                hotel: { id: "hotel", type: "Switch", props: { label: "Include hotel", stateKey: "hotel", defaultValue: true } },
                ground: {
                  id: "ground",
                  type: "Calculation",
                  props: { label: "On-ground budget", stateKey: "ground", how: "multiply", unit: "JPY", terms: [{ label: "Days", value: { state: "days" }, unit: "days" }, { label: "Daily budget", value: { state: "daily" }, unit: "JPY" }] },
                },
                stay: {
                  id: "stay",
                  type: "Calculation",
                  props: {
                    label: "Hotel",
                    stateKey: "stay",
                    how: "multiply",
                    unit: "JPY",
                    note: "Nothing when the hotel is left out.",
                    terms: [{ label: "Include hotel", value: { state: "hotel" } }, { label: "Nights", value: { state: "days" }, unit: "nights" }, { label: "Nightly rate", value: { path: "/hotel/nightly" }, unit: "JPY" }],
                  },
                },
                total: {
                  id: "total",
                  type: "Calculation",
                  props: { label: "Trip total", stateKey: "trip", how: "add", unit: "JPY", terms: [{ label: "On-ground budget", value: { state: "ground" }, unit: "JPY" }, { label: "Hotel", value: { state: "stay" }, unit: "JPY" }] },
                },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: "stream",
    group: "Streaming",
    kind: "stream",
    title: "Tool result arrives mid-answer",
    summary: "Replay a stream event by event: text streams, a surface appears with a value still loading, then a data patch fills it in.",
    prompt: "Did the last deploy regress latency?",
    keywords: ["deploy","latency","p95","error","rate","regress","release","tool"],
    payload: {
      events: [
        { ...env("stream"), seq: 0, type: "message.start", data: { latency: null }, annotations: { "/latency": "loading" } },
        { ...env("stream"), seq: 1, type: "text.delta", partId: "t", delta: "Checking the last deploy" },
        { ...env("stream"), seq: 2, type: "text.delta", partId: "t", delta: " against the previous one (sample data).\n\n" },
        {
          ...env("stream"),
          seq: 3,
          type: "surface.snapshot",
          surface: {
            id: "deploy",
            revision: 0,
            rootId: "root",
            nodes: {
              root: { id: "root", type: "Grid", props: { columns: 2 }, children: ["latency", "errors"] },
              latency: { id: "latency", type: "Kpi", props: { label: "p95 latency", unit: "ms", value: { path: "/latency" } } },
              errors: { id: "errors", type: "Kpi", props: { label: "Error rate", unit: "%", value: { path: "/errors" } } },
            },
          },
        },
        { ...env("stream"), seq: 4, type: "data.patch", ops: [{ op: "replace", path: "/latency", value: 212 }, { op: "add", path: "/errors", value: 0.4 }] },
        { ...env("stream"), seq: 5, type: "text.delta", partId: "t", delta: "Latency is within the usual range; errors are slightly up." },
        { ...env("stream"), seq: 6, type: "message.end" },
      ],
    },
  },
  {
    id: "agent",
    group: "Streaming",
    kind: "stream",
    title: "An agent asks before it acts",
    summary: "The plan fills in as the agent works, then the one step that moves money waits for a person. The card only passes on the answer: your app decides.",
    prompt: "Can you sort out the parcel Ana never got?",
    keywords: ["agent", "refund", "approve", "approval", "permission", "lost", "parcel", "ana", "plan"],
    payload: {
      events: [
        { ...env("agent"), seq: 0, type: "message.start", data: { plan: { goal: "Sort out order FH-20418", steps: refundSteps(0) } } },
        { ...env("agent"), seq: 1, type: "text.delta", partId: "t", delta: "I am on it (sample data)." },
        {
          ...env("agent"),
          seq: 2,
          type: "surface.snapshot",
          surface: { id: "agent", revision: 0, rootId: "root", nodes: { root: { id: "root", type: "Stack", props: {}, children: ["plan"] }, plan: { id: "plan", type: "TaskPlan", props: { data: { path: "/plan" } } } } },
        },
        ...[1, 2].map((at) => ({ ...env("agent"), seq: 2 + at, type: "data.patch" as const, ops: [{ op: "replace" as const, path: "/plan/steps", value: refundSteps(at) }] })),
        {
          ...env("agent"),
          seq: 5,
          type: "data.patch",
          ops: [
            { op: "replace", path: "/plan/steps", value: refundSteps(3) },
            { op: "add", path: "/request", value: { id: "req-318", action: "Refund order FH-20418", target: "Ana Duarte, card ending 4402", by: "Support agent", why: "The parcel was lost and the carrier confirmed it.", amount: 239.82, currency: "USD", effects: ["Sends the money back to the card", "Closes the support request"], undo: false, status: "pending" } },
          ],
        },
        {
          ...env("agent"),
          seq: 6,
          type: "surface.snapshot",
          surface: {
            id: "agent",
            revision: 1,
            rootId: "root",
            nodes: {
              root: { id: "root", type: "Stack", props: {}, children: ["plan", "ask"] },
              plan: { id: "plan", type: "TaskPlan", props: { data: { path: "/plan" } } },
              ask: { id: "ask", type: "Approval", props: { data: { path: "/request" }, onApprove: { action: "answer_request", payload: { id: { path: "/request/id" }, answer: "approve" } }, onDecline: { action: "answer_request", payload: { id: { path: "/request/id" }, answer: "decline" } } } },
            },
          },
        },
        { ...env("agent"), seq: 7, type: "message.end" },
      ],
    },
  },
  {
    id: "release",
    group: "Streaming",
    kind: "stream",
    title: "A release, live",
    summary: "One surface, then only data patches: the steps fill, the gauge sweeps and the ranking reorders. The model writes none of the figures.",
    prompt: "How is the release going?",
    keywords: ["release", "rollout", "progress", "live", "launch", "steps", "gauge", "ranking"],
    payload: {
      events: [
        { ...env("release"), seq: 0, type: "message.start", data: { traffic: 5, steps: releaseSteps(1), regions: releaseRegions([120, 80, 40]) } },
        { ...env("release"), seq: 1, type: "text.delta", partId: "t", delta: "The release is rolling out now (sample data)." },
        {
          ...env("release"),
          seq: 2,
          type: "surface.snapshot",
          surface: {
            id: "release",
            revision: 0,
            rootId: "root",
            nodes: {
              root: { id: "root", type: "Card", props: { title: "Release 412" }, children: ["steps", "gauge", "regions"] },
              steps: { id: "steps", type: "Steps", props: { items: { path: "/steps" }, labelKey: "name", statusKey: "status" } },
              gauge: { id: "gauge", type: "Gauge", props: { label: "Traffic on the new version", unit: "%", value: { path: "/traffic" } } },
              regions: { id: "regions", type: "Ranking", props: { title: "Requests served", label: "region", value: "requests", data: { path: "/regions" } } },
            },
          },
        },
        ...([[25, 1, [310, 420, 160]], [50, 2, [640, 590, 780]], [80, 2, [910, 1180, 1240]], [100, 4, [1320, 1490, 1860]]] as const).map(([traffic, step, requests], i) => ({
          ...env("release"),
          seq: 3 + i,
          type: "data.patch" as const,
          ops: [{ op: "replace" as const, path: "/traffic", value: traffic }, { op: "replace" as const, path: "/steps", value: releaseSteps(step) }, { op: "replace" as const, path: "/regions", value: releaseRegions(requests) }],
        })),
        { ...env("release"), seq: 7, type: "message.end" },
      ],
    },
  },
  {
    id: "invalid",
    group: "Safety",
    kind: "message",
    title: "Rejected spec",
    summary: "An invented number, an unsafe link and an unknown component. Parergon refuses each, explains why, and keeps the prose.",
    prompt: "Summarize revenue growth with a source link",
    keywords: ["growth","source","link","unsafe","embed","html","rejected","invalid","refuse"],
    payload: {
      mode: "planned",
      data: { revenue: 774050 },
      message: {
        id: "invalid",
        status: "complete",
        parts: [
          { type: "text", id: "t", text: "Revenue grew strongly this quarter." },
          {
            type: "surface",
            id: "bad",
            surface: {
              id: "bad",
              revision: 0,
              rootId: "root",
              nodes: {
                root: { id: "root", type: "Stack", props: {}, children: ["kpi", "link", "widget"] },
                kpi: { id: "kpi", type: "Kpi", props: { label: "Revenue", value: 4200000, unit: "USD" } },
                link: { id: "link", type: "Citation", props: { label: "Source", href: "javascript:alert(1)" } },
                widget: { id: "widget", type: "HtmlEmbed", props: { html: "<script>alert(1)</script>" } },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: "actions",
    group: "Planned",
    kind: "message",
    title: "Host action with confirmation",
    summary: "Buttons can only call actions the host registered. Switch to Pro asks for confirmation, shows progress and blocks double submits; the unregistered delete button is refused on its own surface.",
    prompt: "Can I upgrade to the Pro plan?",
    keywords: ["plan","pro","upgrade","starter","billing","sso","audit","delete","workspace","button","action"],
    actions: ["change_plan"],
    payload: {
      mode: "planned",
      message: {
        id: "actions",
        status: "complete",
        parts: [
          { type: "text", id: "t", text: "You are on the Starter plan. Pro adds audit logs and SSO." },
          {
            type: "surface",
            id: "plan",
            surface: {
              id: "plan",
              revision: 0,
              rootId: "root",
              nodes: {
                root: { id: "root", type: "Button", props: { label: "Switch to Pro", variant: "primary", onPress: { action: "change_plan", payload: { plan: "pro" } } } },
              },
            },
          },
          {
            type: "surface",
            id: "danger",
            surface: {
              id: "danger",
              revision: 0,
              rootId: "delete",
              nodes: {
                delete: { id: "delete", type: "Button", props: { label: "Delete workspace", variant: "danger", onPress: { action: "delete_workspace" } } },
              },
            },
          },
        ],
      },
    },
  },
  {
    id: "ai-sdk",
    group: "Adapters",
    kind: "ai-sdk",
    title: "AI SDK message",
    summary: "A UIMessage with a trusted tool result becomes grounded data; descriptors turn it into a table. Untrusted tools are never grounded.",
    prompt: "Which support tickets are still open?",
    keywords: ["ticket","tickets","support","open","issue","priority","ai sdk","sdk"],
    payload: {
      trustedTools: ["searchTickets"],
      descriptors: [{ path: "/tools/call_1/tickets", kind: "table", label: "Open tickets", key: "id", provenance: { source: "Sample help desk" } }],
      uiMessage: {
        id: "ai-sdk",
        role: "assistant",
        parts: [
          { type: "text", text: "Three tickets are still open (sample data):", state: "done" },
          {
            type: "tool-searchTickets",
            toolCallId: "call_1",
            state: "output-available",
            input: { status: "open" },
            output: {
              tickets: [
                { id: "T-104", title: "Export times out", priority: "high", age: 6 },
                { id: "T-117", title: "SSO redirect loop", priority: "high", age: 2 },
                { id: "T-121", title: "Typo in invoice email", priority: "low", age: 1 },
              ],
            },
          },
          { type: "tool-webSearch", toolCallId: "call_2", state: "output-available", input: { q: "pricing" }, output: { claim: "Revenue doubled" } },
        ],
      } as UIMessageLike,
    },
  },
];
