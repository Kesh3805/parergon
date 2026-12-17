/** One example for each agent card: sample data, and the node that draws it. For tests, for a gallery, and to show a model what to write. */
import type { Example } from "../packs/examples.js";

const card = (type: string, use: string, data: unknown, props: object = {}): Example => ({ use, data: { it: data }, node: { type, props: { data: { path: "/it" }, ...props } } });
/** The answer carries the id of the record on show, read from the data like every other value. */
const answer = (...names: string[]) => Object.fromEntries(names.map((n) => [n, { action: "catalog.demo", payload: { id: { path: "/it/id" }, answer: n.slice(2).toLowerCase() } }]));

export const agentExamples: { readonly [type: string]: Example } = {
  Source: card("Source", "One source, with what it supports and what it leaves open.", {
    title: "Storage pricing, EU regions", url: "https://docs.example.com/pricing/storage", publisher: "Northwind Cloud", kind: "primary", published: "2026-05-28", retrieved: "2026-06-03T14:32Z",
    quote: "Local NVMe storage is included in the hourly price of storage-optimised instances.",
    supports: ["The hourly price of the instance", "Local storage is included"], missing: ["What traffic between regions costs"],
  }),
  Citations: card("Citations", "The sources of an answer. It counts how many sites they come from.", [
    { title: "Storage pricing, EU regions", url: "https://docs.example.com/pricing/storage", kind: "primary", published: "2026-05-28" },
    { title: "Instance types and their disks", url: "https://docs.example.com/instances", kind: "primary", published: "2026-04-11" },
    { title: "NVMe throughput on three clouds", url: "https://bench.example.org/nvme-2026", kind: "secondary", published: "2026-03-19" },
  ]),
  Evidence: card("Evidence", "Claims beside the sources for and against them.", [
    { claim: "Northwind is cheaper at 4 TB of local storage", evidence: [{ source: "Storage pricing, EU regions", stance: "supports", note: "Lists the hourly price" }, { source: "Contoso price list", stance: "supports", note: "Lists a higher price for the same size" }] },
    { claim: "Its disks are as fast", evidence: [{ source: "NVMe throughput on three clouds", stance: "supports", note: "Within 4% for large reads" }, { source: "Independent write test", stance: "disputes", note: "A third slower for small writes" }] },
    { claim: "Prices will hold for a year", evidence: [] },
  ]),
  Brief: card("Brief", "Finished research: the answer, what it rests on, and what is still open.", {
    question: "Which cloud is cheapest for 4 TB of fast local storage?", updated: "2026-06-03T14:40Z",
    answer: "Northwind, if most of the work is reading. For many small writes the other two are faster.",
    findings: [{ text: "Northwind lists the lowest hourly price at this size.", sources: ["s1"] }, { text: "Large reads are about as fast on all three.", sources: ["s2"] }, { text: "A yearly contract usually lowers the price further." }],
    sources: [{ id: "s1", title: "Storage pricing, EU regions", url: "https://docs.example.com/pricing/storage" }, { id: "s2", title: "NVMe throughput on three clouds", url: "https://bench.example.org/nvme-2026" }],
    open: ["What traffic between regions would add"],
  }),
  TaskPlan: card("TaskPlan", "What an agent means to do, and how far it is.", {
    goal: "Move the billing service to the new database", updated: "2026-06-03T09:41Z",
    steps: [{ name: "Copy the tables", status: "done", note: "18 tables" }, { name: "Compare every row", status: "done" }, { name: "Send reads to the copy", status: "running", who: "Migration agent" }, { name: "Switch writes over", status: "needs_approval", note: "Waits for the on-call engineer" }, { name: "Remove the old tables", status: "todo" }],
  }),
  RunLog: card("RunLog", "What an agent did, step by step, with every call it made.", {
    title: "Weekly sales report", status: "done", started: "2026-06-03T07:00:00Z", ended: "2026-06-03T07:01:12Z",
    steps: [
      { name: "Read last week's orders", status: "done", seconds: 4.2, calls: [{ tool: "orders.search", status: "done", ms: 3900, input: { from: "2026-05-25", to: "2026-05-31" }, output: { rows: 1184 } }] },
      { name: "Look up refunds", status: "done", seconds: 48.5, note: "The first attempt timed out", calls: [{ tool: "refunds.list", status: "failed", ms: 30000, error: "The service did not answer within 30 seconds." }, { tool: "refunds.list", status: "done", ms: 17400, output: { rows: 37 } }] },
      { name: "Write the summary", status: "done", seconds: 19.3 },
    ],
  }),
  ToolCall: card("ToolCall", "One call to a tool, with what went in and what came back.", { tool: "calendar.create_event", status: "done", started: "2026-06-03T10:12:04Z", ms: 840, input: { title: "Supplier review", start: "2026-06-09T14:00", guests: 4, access_token: "sample" }, output: { id: "evt_2041", link: "calendar/evt_2041" } }),
  BackgroundRun: card("BackgroundRun", "Work that goes on while you do something else.", { title: "Reading 240 supplier contracts", status: "running", done: 156, total: 240, now: "Looking for renewal dates", next: "List those that renew this quarter", started: "2026-06-03T08:15Z", updated: "2026-06-03T09:02Z" }),
  Approval: card("Approval", "What an agent asks before it acts. Your app decides what happens next.", {
    id: "req-318", action: "Refund order FH-20418", target: "Ana Duarte, card ending 4402", by: "Support agent", why: "The parcel was lost and the carrier confirmed it.", amount: 239.82, currency: "USD",
    effects: ["Sends the money back to the card", "Closes the support request"], undo: false, expires: "2026-06-04T18:00Z", status: "pending",
  }, answer("onApprove", "onDecline")),
  Changes: card("Changes", "What would change, before and after.", {
    title: "Pro plan",
    changes: [{ field: "Monthly price", before: 24, after: 29, unit: "USD" }, { field: "Seats", before: "Up to 5", after: "Up to 10" }, { field: "Audit log", after: "90 days" }, { field: "Phone support", before: "Weekdays" }],
  }),
  Automation: card("Automation", "Work that repeats, and how it has been going.", {
    name: "Watch for late deliveries", when: "Every weekday at 08:00", does: "Checks open parcels and writes to the customer when one is a day late.", on: true, next: "2026-06-04T08:00", timezone: "Europe/Lisbon",
    runs: ["done", "done", "done", "failed", "done", "done", "done"].map((status, i) => ({ at: `2026-0${i < 3 ? 5 : 6}-${["27", "28", "29", "01", "02", "03", "03"][i]}T${i === 6 ? "12" : "08"}:00`, status })),
  }),
  EventFeed: card("EventFeed", "What happened, newest first. Repeats are told once.", [
    { event: "Checkout latency back to normal", at: "2026-06-03T11:20Z", source: "Monitor", level: "info" },
    { event: "Checkout slower than usual", at: "2026-06-03T11:05Z", source: "Monitor", level: "warning", detail: "412 ms at the 95th percentile" },
    { event: "Payment provider timed out", at: "2026-06-03T11:04Z", source: "Payments", level: "error" },
    { event: "Payment provider timed out", at: "2026-06-03T11:03Z", source: "Payments", level: "error" },
    { event: "Payment provider timed out", at: "2026-06-03T11:01Z", source: "Payments", level: "error" },
    { event: "Release 412 went out", at: "2026-06-02T16:30Z", source: "Deploys", level: "info" },
  ]),
  Insight: card("Insight", "Something an agent noticed, and what it rests on.", {
    id: "ins-77", about: "Stock", seen: "2026-06-03T07:30Z", insight: "The down sleeping bag will sell out before the next delivery", why: "It sells faster than in May, and the delivery was moved to 24 June.",
    evidence: ["18 left in stock", "About 4 sold a day this week"], suggestion: "Order 60 more from the second supplier",
  }, answer("onAccept", "onDismiss")),
  Memory: card("Memory", "One thing an agent remembers, and where it learned it.", {
    id: "mem-12", memory: "Prefers reports as a table, with totals at the top", kind: "preference", from: "A chat about the May report", learned: "2026-05-04", used: "2026-06-01", conflict: "On 1 June you asked for a chart instead.",
  }, answer("onKeep", "onForget")),
  Artifact: card("Artifact", "A file an agent made, and its versions.", {
    name: "Supplier review, June.pdf", kind: "Report", bytes: 2_480_000, pages: 12, version: "3", by: "Research agent", updated: "2026-06-03T15:10Z", summary: "Six suppliers compared on price, delivery time and returns.",
    versions: [{ version: "3", at: "2026-06-03T15:10Z", by: "Research agent", note: "Added delivery times" }, { version: "2", at: "2026-06-03T11:42Z", by: "Ana Duarte", note: "Corrected two prices" }, { version: "1", at: "2026-06-02T17:05Z", by: "Research agent" }],
  }),
};
