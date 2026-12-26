/** What three tools return. The shapes are made up, and unlike each other on purpose. */
export const results = {
  Invoices: {
    question: "Who owes us money?",
    words: "Four invoices are unpaid, and two are overdue.",
    data: {
      currency: "USD",
      owed_total: 4541.25,
      invoices: [
        { customer: "Harbour Foods", amount: 1240.5, due_date: "2026-12-03", status: "overdue" },
        { customer: "Northside Clinic", amount: 860, due_date: "2026-12-10", status: "overdue" },
        { customer: "Oak & Fern", amount: 315, due_date: null, status: "open" },
        { customer: "Kettle Lane Bakery", amount: 2125.75, due_date: "2026-12-31", status: "open" },
      ],
    },
  },
  Temperatures: {
    question: "Is the cold room all right?",
    words: "It was warm on 21 December, and has come back down.",
    data: {
      site: "Dock 4",
      readings: [
        { date: "2026-12-17", highest_celsius: 3.9 },
        { date: "2026-12-18", highest_celsius: 4.2 },
        { date: "2026-12-19", highest_celsius: 4 },
        { date: "2026-12-20", highest_celsius: 4.1 },
        { date: "2026-12-21", highest_celsius: 6.8 },
        { date: "2026-12-22", highest_celsius: 4.4 },
        { date: "2026-12-23", highest_celsius: 4.1 },
      ],
    },
  },
  Jobs: {
    question: "How is hiring going?",
    words: "Night driver has the most applicants.",
    data: {
      data: {
        jobs: {
          edges: [
            { node: { title: "Night driver", stats: { applied: 34, interviewed: 6 } } },
            { node: { title: "Site electrician", stats: { applied: 9, interviewed: 2 } } },
            { node: { title: "Shift lead", stats: { applied: 21, interviewed: 4 } } },
          ],
        },
      },
    },
  },
} as const;
export type Tool = keyof typeof results;
