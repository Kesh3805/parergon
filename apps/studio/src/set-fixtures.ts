/** One example for each component in the chart, comparing and planning sets. All of it is sample data. */
import type { Fixture } from "./catalog-fixtures";

const bind = (path: string) => ({ path });
const round = (n: number) => Math.round(n);

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = ["8 am", "10 am", "12 pm", "2 pm", "4 pm", "6 pm", "8 pm"];
/** Busiest at noon and at six, more so at the weekend. The same on every load. */
const orders = DAYS.flatMap((day, d) => HOURS.map((hour, h) => ({ day, hour, orders: d === 6 && h === 0 ? null : round(6 + 34 * Math.exp(-((h - 2) ** 2) / 1.6) + (d > 3 ? 46 : 22) * Math.exp(-((h - 5) ** 2) / 1.2) + ((d * 7 + h * 3) % 5)) })));
const sales = Array.from({ length: 61 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 3, 1 + i));
  const weekend = date.getUTCDay() % 6 === 0;
  return { date: date.toISOString().slice(0, 10), sales: i === 25 ? null : round((weekend ? 300 : 900) + 420 * Math.sin(i / 6) + ((i * 37) % 11) * 22) };
});
const replies = Array.from({ length: 64 }, (_, i) => ({ ticket: `Ticket ${1040 + i}`, minutes: round(8 + 26 * ((i * 0.618) % 1) ** 2 + 9 * ((i * 0.381) % 1) + (i % 21 === 0 ? 34 : 0)) }));

export const SET_FIXTURES: { readonly [type: string]: Fixture } = {
  Heatmap: {
    use: "Two dimensions at once. Point at a cell, or use the arrow keys, to read it.",
    data: { orders },
    node: { type: "Heatmap", props: { title: "Orders by day and hour", data: bind("/orders"), x: "hour", y: "day", value: "orders", unit: "orders" } },
  },
  Waterfall: {
    use: "How one figure became another.",
    data: { start: 182000, changes: [{ what: "New plans", amount: 46200 }, { what: "Upgrades", amount: 21800 }, { what: "Downgrades", amount: -9400 }, { what: "Cancelled", amount: -17900 }] },
    node: { type: "Waterfall", props: { title: "Revenue, January to June", data: bind("/changes"), name: "what", value: "amount", unit: "USD", from: bind("/start"), fromLabel: "January", totalLabel: "June" } },
  },
  Funnel: {
    use: "Stages that lose some on the way.",
    data: { steps: [{ step: "Visited", people: 12480 }, { step: "Signed up", people: 4310 }, { step: "Invited a teammate", people: 1876 }, { step: "Paid", people: 642 }] },
    node: { type: "Funnel", props: { title: "From visit to paid", data: bind("/steps"), name: "step", value: "people" } },
  },
  BeforeAfter: {
    use: "What each row was, and what it became.",
    data: { pages: [{ page: "Home", was: 4.2, now: 1.6 }, { page: "Search", was: 3.1, now: 1.9 }, { page: "Product", was: 2.4, now: 1.2 }, { page: "Checkout", was: 1.8, now: 2.3 }] },
    node: { type: "BeforeAfter", props: { title: "Load time", data: bind("/pages"), name: "page", before: "was", after: "now", beforeLabel: "March", afterLabel: "June", unit: "s" } },
  },
  Derived: {
    use: "One figure worked out from two, with the working in view.",
    data: { seats: { bought: 50, used: 38 } },
    node: { type: "Derived", props: { label: "Seats left", how: "less", first: bind("/seats/bought"), firstLabel: "Bought", second: bind("/seats/used"), secondLabel: "Used" } },
  },
  Groups: {
    use: "Rows added up, averaged or counted by a field, or by month.",
    data: { tickets: [{ team: "Billing", hours: 3.5 }, { team: "Access", hours: 1.2 }, { team: "Billing", hours: 9 }, { team: "Delivery", hours: 5.5 }, { team: "Access", hours: 2 }, { team: "Delivery", hours: 4 }] },
    node: { type: "Groups", props: { title: "Hours to reply, by team", data: bind("/tickets"), by: "team", how: "avg", value: "hours", unit: "h" } },
  },
  Dots: {
    use: "A part of a whole, as dots people can count.",
    data: { seats: { used: 37, all: 60 } },
    node: { type: "Dots", props: { title: "Seats in use", value: bind("/seats/used"), of: bind("/seats/all"), noun: "seats" } },
  },
  Spread: {
    use: "Where every value lies, so an average cannot hide the slow ones.",
    data: { replies },
    node: { type: "Spread", props: { title: "Time to first reply", data: bind("/replies"), name: "ticket", value: "minutes", unit: "min" } },
  },
  Ranges: {
    use: "The low and high of each row on one scale.",
    data: { week: [{ day: "Today", low: 11, high: 19 }, { day: "Tuesday", low: 12, high: 22 }, { day: "Wednesday", low: 14, high: 25 }, { day: "Thursday", low: 13, high: 20 }, { day: "Friday", low: 9, high: 16 }] },
    node: { type: "Ranges", props: { title: "Lisbon this week", data: bind("/week"), name: "day", low: "low", high: "high", unit: "°C" } },
  },
  Mix: {
    use: "What a whole is made of. Press a part to pick it out.",
    data: { spend: [{ what: "Housing", amount: 1450 }, { what: "Food", amount: 620 }, { what: "Transport", amount: 280 }, { what: "Savings", amount: 500 }, { what: "Fun", amount: 210 }] },
    node: { type: "Mix", props: { title: "Where May went", data: bind("/spend"), name: "what", value: "amount", unit: "USD" } },
  },
  Calendar: {
    use: "A value for each day, month by month.",
    data: { sales },
    node: { type: "Calendar", props: { title: "Daily sales", data: bind("/sales"), date: "date", value: "sales", unit: "USD" } },
  },

  Versus: {
    use: "Two things, measure by measure.",
    data: { trips: [{ what: "Price", train: 118, plane: 164, unit: "EUR" }, { what: "Door to door", train: 4.5, plane: 5.2, unit: "h" }, { what: "Carbon", train: 9, plane: 142, unit: "kg" }, { what: "Bags included", train: 2, plane: 1 }] },
    node: { type: "Versus", props: { title: "Train or plane", data: bind("/trips"), name: "what", left: "train", right: "plane", leftLabel: "Train", rightLabel: "Plane", unitKey: "unit" } },
  },
  Matrix: {
    use: "Options across, features down.",
    data: { plans: [{ plan: "Starter", history: 30, sso: false, api: true, audit: false, support: "Email" }, { plan: "Team", history: 365, sso: false, api: true, audit: true, support: "Email" }, { plan: "Business", history: 1095, sso: true, api: true, audit: true, support: "Phone" }] },
    node: { type: "Matrix", props: { title: "What each plan has", data: bind("/plans"), name: "plan", features: [{ key: "history", label: "History", unit: "days" }, { key: "api", label: "API" }, { key: "audit", label: "Audit log" }, { key: "sso", label: "Single sign-on" }, { key: "support", label: "Support" }] } },
  },
  Shelf: {
    use: "Cards to swipe through.",
    data: {
      places: [
        { name: "Casa do Rio", about: "Quiet rooms over the river, ten minutes from the old town.", night: 142, rating: 4.7 },
        { name: "Hotel Alfama", about: "On the tram line. The rooftop is open until midnight.", night: 118, rating: 4.4 },
        { name: "The Tannery", about: "A former workshop with long tables and fast internet.", night: 96, rating: 4.5 },
        { name: "Praia House", about: "Two streets from the beach. No lift.", night: 88, rating: null },
      ],
    },
    node: { type: "Shelf", props: { title: "Places to stay", data: bind("/places"), name: "name", note: "about", fields: [{ key: "night", label: "A night", unit: "EUR" }, { key: "rating", label: "Guests say" }] } },
  },
  Scorecard: {
    use: "Figures against their goals. What is met is worked out, never claimed.",
    data: { goals: [{ what: "New customers", now: 214, goal: 200 }, { what: "Renewals", now: 91, goal: 95, unit: "%" }, { what: "Revenue", now: 412000, goal: 450000, unit: "USD" }, { what: "Reviews", now: 61, goal: 50 }] },
    node: { type: "Scorecard", props: { title: "Goals for the quarter", data: bind("/goals"), name: "what", value: "now", goal: "goal", unitKey: "unit" } },
  },
  Board: {
    use: "Items in lanes by a field.",
    data: { work: [{ task: "Write the changelog", state: "To do", who: "Ana" }, { task: "Check contrast in dark", state: "To do", who: "Bo" }, { task: "Move billing to the new API", state: "Doing", who: "Ana" }, { task: "Invite the first ten teams", state: "Done", who: "Chidi" }, { task: "Name the release", state: "Done", who: "Bo" }] },
    node: { type: "Board", props: { title: "Launch work", data: bind("/work"), name: "task", lane: "state", lanes: ["To do", "Doing", "In review", "Done"], detail: "who" } },
  },

  Schedule: {
    use: "A day in order, with free time and overlaps worked out.",
    data: { day: [{ what: "Stand-up", from: "2026-06-03T09:30", to: "2026-06-03T09:45", where: "Room 2" }, { what: "Design review", from: "2026-06-03T10:30", to: "2026-06-03T12:00", where: "Room 4" }, { what: "Call with the bank", from: "2026-06-03T11:45", to: "2026-06-03T12:15", where: "Phone" }, { what: "Focus time", from: "2026-06-03T14:00", to: "2026-06-03T16:30", where: null }] },
    node: { type: "Schedule", props: { title: "Your Wednesday", data: bind("/day"), name: "what", start: "from", end: "to", detail: "where" } },
  },
  Roadmap: {
    use: "Work that takes weeks or months, on one time scale.",
    data: { plan: [{ what: "Research", from: "2026-01-12", to: "2026-02-20", who: "Ana" }, { what: "Design", from: "2026-02-09", to: "2026-04-03", who: "Bo" }, { what: "Build", from: "2026-03-16", to: "2026-06-12", who: "Chidi" }, { what: "Beta", from: "2026-06-01", to: "2026-07-03", who: "Everyone" }] },
    node: { type: "Roadmap", props: { title: "New checkout", data: bind("/plan"), name: "what", start: "from", end: "to", detail: "who" } },
  },
  Draft: {
    use: "A message to finish and send. What the data knows is filled in; the rest is for the reader.",
    data: { order: { name: "Maya", order: "A-1043", days: 3 } },
    node: {
      type: "Draft",
      props: {
        title: "Reply to Maya",
        text: "Hi {name}, sorry about the wait. Order {order} left our warehouse today and should be with you in {days} days. As a thank-you, {gift}. Best, {signature}",
        values: { name: bind("/order/name"), order: bind("/order/order"), days: bind("/order/days") },
        stateKey: "reply",
        onSend: { action: "catalog.demo", payload: { text: { state: "reply" } } },
        sendLabel: "Send reply",
      },
    },
  },
  Ask: {
    use: "What the reader may ask next.",
    data: { next: ["Why did March drop?", "Compare with last year", "Which region grew most?", "Show only new customers"] },
    node: { type: "Ask", props: { title: "Ask next", questions: bind("/next"), stateKey: "question", onAsk: { action: "catalog.demo", payload: { question: { state: "question" } } } } },
  },
  Flashcards: {
    use: "Cards to learn from. Turn one over, then say whether you knew it.",
    data: { cards: [{ front: "Bom dia", back: "Good morning" }, { front: "Quanto custa?", back: "How much is it?" }, { front: "A conta, por favor", back: "The bill, please" }] },
    node: { type: "Flashcards", props: { title: "Portuguese for a weekend", cards: bind("/cards") } },
  },
};
