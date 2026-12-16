import { ParergonMessage, ParergonProvider, type HostAction, type NormalizedMessageInput } from "@parergon/react";

const data = {
  revenue: -1234567.8,
  months: [
    { month: "2026-01", actual: 412000, plan: 380000 },
    { month: "2026-02", actual: 288000, plan: 385000 },
    { month: "2026-03", actual: null, plan: 390000 }, // No figure: the line breaks here.
    { month: "2026-04", actual: -96000, plan: 395000 },
    { month: "2026-05", actual: 240000, plan: 400000 },
    { month: "2026-06", actual: 505000, plan: 405000 },
  ],
  accounts: [
    { name: "Consolidated Northwind Industries Holdings (EMEA)", contact: "bartholomew.fitzgerald@northwind-industries-holdings.example.com", due: 1284560.5, late: 0 },
    { name: "Jo", contact: null, due: 0, late: 1 },
    { name: "Aleksandra Wiśniewska-Kowalczyk", contact: "a.wisniewska@example.com", due: -450, late: 212 },
  ],
};

const actions: Record<string, HostAction> = {
  // Your server said no. What was typed stays, and the reason is shown.
  set_limit: {
    handler: async () => {
      throw new Error("The limit needs a second approval.");
    },
  },
};

const message = (caption: string, limit: string): NormalizedMessageInput => ({
  id: "hard",
  parts: [
    {
      type: "surface",
      id: "hard",
      surface: {
        id: "hard",
        revision: 0,
        rootId: "all",
        nodes: {
          all: { id: "all", type: "Stack", props: {}, children: ["figures", "trend", "accounts", "form"] },
          figures: { id: "figures", type: "Grid", props: { columns: 3 }, children: ["net", "margin", "forecast"] },
          net: { id: "net", type: "Kpi", props: { label: "Net revenue after refunds and adjustments", unit: "USD", value: { path: "/revenue" } } },
          margin: { id: "margin", type: "Kpi", props: { label: "Margin", unit: "%", value: { path: "/margin" } } },
          forecast: { id: "forecast", type: "Kpi", props: { label: "Forecast", unit: "USD", value: { path: "/forecast" } } },
          trend: { id: "trend", type: "LineChart", props: { title: "Actual against plan", unit: "USD", x: "month", xLabel: "Month", y: ["actual", "plan"], labels: ["Actual", "Plan"], data: { path: "/months" } } },
          accounts: {
            id: "accounts",
            type: "Table",
            props: {
              caption,
              rows: { path: "/accounts" },
              columns: [
                { key: "name", label: "Account" },
                { key: "due", label: "Due", unit: "USD" },
                { key: "late", label: "Days late" },
                { key: "contact", label: "Contact" },
              ],
            },
          },
          form: { id: "form", type: "Form", props: { title: limit, submitLabel: "Set the limit", onSubmit: { action: "set_limit", payload: { note: { state: "note" } } } }, children: ["note"] },
          note: { id: "note", type: "TextField", props: { label: "Why this account needs a higher limit than the others", stateKey: "note", defaultValue: "Three large orders are due in the same week." } },
        },
      },
    },
  ],
});

export default function HardCases({ caption = "Accounts", limit = "Credit limit" }) {
  return (
    <ParergonProvider actions={actions}>
      <ParergonMessage message={message(caption, limit)} data={data} annotations={{ "/margin": "suppressed", "/forecast": "loading" }} />
    </ParergonProvider>
  );
}
