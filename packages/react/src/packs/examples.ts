/**
 * One example for each business card: sample data, and the node that draws it. Nearly all are given a path and
 * nothing else. For tests, for a gallery, and to show a model what to write.
 */
export interface Example {
  /** One line on what the card is for. */
  readonly use: string;
  readonly data: { readonly [key: string]: unknown };
  readonly node: { readonly type: string; readonly props: { readonly [key: string]: unknown } };
}

const card = (type: string, use: string, data: unknown, props: object = {}): Example => ({ use, data: { it: data }, node: { type, props: { data: { path: "/it" }, ...props } } });
/** Ninety days that were all up, but for those named. */
const days = (except: Record<number, number | null>) => Array.from({ length: 90 }, (_, i) => (i in except ? except[i]! : 100));

export const packExamples: { readonly [type: string]: Example } = {
  Product: card("Product", "One thing for sale. It works out the saving.", { name: "Trail 40 backpack", brand: "Fernhill", price: 129, was: 165, currency: "USD", rating: 4.6, reviews: 1284, stock: 6, description: "Forty litres, a framed back and a cover for the rain." }),
  Receipt: card("Receipt", "An order or a bill. It adds up the lines and checks the total.", { store: "Fernhill Outdoor", order: "FH-20418", date: "2026-06-03", currency: "USD", items: [{ name: "Trail 40 backpack", price: 129 }, { name: "Merino socks", price: 18.5, quantity: 3 }, { name: "Steel bottle", price: 32 }], shipping: 6, tax: 17.32, total: 239.82, status: "Paid" }),
  Parcel: card("Parcel", "Where a delivery is.", { carrier: "Northpost", tracking: "NP 4471 2093", from: "Leeds", to: "Bristol", eta: "2026-06-05", events: [{ status: "Order packed", at: "2026-06-03T16:20", location: "Leeds" }, { status: "Left the depot", at: "2026-06-03T22:05", location: "Leeds" }, { status: "At the sorting centre", at: "2026-06-04T04:40", location: "Birmingham" }, { status: "Out for delivery", done: false }, { status: "Delivered", done: false }] }),
  Flight: card("Flight", "A flight as a boarding pass. With offsets, it works out how long it takes.", { airline: "Meridian", flight: "MD 482", from: "LHR", originCity: "London", to: "JFK", destinationCity: "New York", departure: "2026-06-12T11:20+01:00", arrival: "2026-06-12T14:15-04:00", boarding: "10:35", terminal: "5", gate: "B42", seat: "14A", cabin: "Economy", status: "On time" }),
  Stay: card("Stay", "A booking. It counts the nights and what they cost.", { hotel: "The Harbour House", location: "Old Town, Lisbon", checkIn: "2026-06-12", checkOut: "2026-06-16", pricePerNight: 184, currency: "EUR", rating: 4.8, reviewCount: 612, roomType: "Double, sea view", guests: 2 }),
  Forecast: card("Forecast", "The weather at a place, hour by hour.", { city: "Lisbon", temperature: 24, feelsLike: 26, condition: "Clear, then cloud", high: 27, low: 17, scale: "C", wind: "14 km/h", hourly: [["09:00", 19, 0], ["11:00", 22, 0], ["13:00", 25, 5], ["15:00", 27, 10], ["17:00", 26, 35], ["19:00", 23, 60], ["21:00", 20, 70]].map(([time, temp, rain]) => ({ time, temp, rain })) }),
  Ledger: card("Ledger", "Money in and out, day by day.", [{ merchant: "Salary", amount: 3200, date: "2026-06-03", category: "Income" }, { merchant: "Greenway Market", amount: -64.2, date: "2026-06-03", category: "Groceries" }, { merchant: "City Transit", amount: -2.8, date: "2026-06-03", category: "Travel" }, { merchant: "Lumen Energy", amount: -88, date: "2026-06-02", category: "Bills" }, { merchant: "Corner Café", amount: -7.4, date: "2026-06-02", category: "Eating out" }], { unit: "USD" }),
  Budget: card("Budget", "What was spent of each limit, and what is left.", [{ category: "Groceries", spent: 412, limit: 500 }, { category: "Eating out", spent: 236, limit: 180 }, { category: "Travel", spent: 64, limit: 150 }, { category: "Fun", spent: 90, limit: 120 }], { unit: "USD", title: "June budget" }),
  Quote: card("Quote", "The price of a share, coin or rate, and how it changed.", { company: "Northwind Industries", ticker: "NWND", price: 142.36, previousClose: 138.9, currency: "USD", dayLow: 138.12, dayHigh: 143.05, history: [131, 133.4, 132.2, 135.8, 134.9, 137.1, 136.2, 138.9, 140.4, 139.6, 142.36], updated: "2026-06-03T16:00" }),
  Case: card("Case", "A support request and what was said.", { id: "CS-1042", subject: "Charged twice for June", status: "open", priority: "high", requester: "Dana Whitfield", assignee: "Ravi", created: "2026-06-03T09:12", messages: [{ from: "Dana Whitfield", text: "I see two charges for June on my card. Can you look into it?", at: "2026-06-03T09:12" }, { from: "Ravi", text: "Sorry about that. I can see both, and the second one is ours. I'm sending it back now.", at: "2026-06-03T09:31", ours: true }, { from: "Dana Whitfield", text: "Thank you, that was quick.", at: "2026-06-03T09:34" }] }),
  Uptime: card("Uptime", "How each service held up, day by day.", [{ service: "Website", days: days({ 41: 99.4 }) }, { service: "Payments", days: days({ 12: 96.1, 13: 99.2, 70: 99.8 }) }, { service: "Search", days: days({ 3: null, 4: null, 55: 99.1 }) }]),
  Recipe: card("Recipe", "Something to cook. Change the servings and the amounts follow.", { title: "Lemon and pea risotto", servings: 2, minutes: 35, ingredients: [{ name: "Risotto rice", amount: 160, unit: "g" }, { name: "Vegetable stock", amount: 0.75, unit: "l" }, { name: "Peas", amount: 120, unit: "g" }, { name: "Lemon", amount: 0.5 }, { name: "Salt and pepper" }], steps: ["Toast the rice in oil until its edges turn clear.", "Add the stock a ladle at a time, stirring, for about twenty minutes.", "Stir in the peas and lemon, rest for two minutes, then serve."] }),
  Nutrition: card("Nutrition", "What is in a serving.", { food: "Lemon and pea risotto", serving: "one bowl", calories: 430, nutrients: [{ name: "Carbohydrate", amount: 72, unit: "g", daily: 26 }, { name: "Protein", amount: 13, unit: "g", daily: 26 }, { name: "Fat", amount: 9, unit: "g", daily: 12 }, { name: "Salt", amount: 1.1, unit: "g", daily: 18 }] }),
  Menu: card("Menu", "Dishes or services with their prices, by section.", [{ dish: "Charred leeks", price: 9, section: "To start", description: "Romesco, hazelnuts", tags: ["Vegan"] }, { dish: "Crab on toast", price: 13, section: "To start" }, { dish: "Lemon and pea risotto", price: 17, section: "Mains", tags: ["Vegetarian"] }, { dish: "Roast hake", price: 23, section: "Mains", description: "Brown butter, capers" }], { unit: "GBP", title: "Tonight" }),
  Vitals: card("Vitals", "Readings against the range given for each. It never says what one means.", [{ test: "Resting heart rate", value: 62, unit: "bpm", low: 50, high: 90, date: "2026-06-03" }, { test: "Vitamin D", value: 41, unit: "nmol/L", low: 50, high: 125, date: "2026-05-20" }, { test: "Ferritin", value: 88, unit: "µg/L", low: 30, high: 200, date: "2026-05-20" }]),
  Doses: card("Doses", "What to take, and when.", [{ medicine: "Sample A", dose: "1 tablet", times: ["08:00", "20:00"], instructions: "With food" }, { medicine: "Sample B", dose: "5 ml", times: ["08:00"] }, { medicine: "Sample C", dose: "1 capsule", times: ["22:00"] }]),
  Listing: card("Listing", "A home for sale or rent, with its price for each unit of area.", { address: "14 Orchard Lane", location: "Bristol", type: "Terraced house", price: 465000, currency: "GBP", bedrooms: 3, bathrooms: 2, area: 112, areaUnit: "m²" }),
  Loan: card("Loan", "What a loan costs each month. Move the deposit and the years.", { price: 465000, deposit: 93000, rate: 4.4, years: 30, currency: "GBP" }),
  Quiz: card("Quiz", "Questions to answer, one at a time.", [{ question: "Which planet has the shortest year?", options: ["Venus", "Mercury", "Mars"], answer: "Mercury", explanation: "It goes around the Sun in 88 days." }, { question: "What does a barometer measure?", options: ["Air pressure", "Humidity", "Wind speed"], answer: 0 }, { question: "Which of these is a prime number?", options: ["21", "27", "29"], answer: "29", explanation: "The others can be divided by 3." }], { title: "Three quick ones" }),
  Course: card("Course", "Lessons, and how much of them is left.", { title: "Photography from the start", instructor: "Mina Okafor", lessons: [{ name: "Light", minutes: 12, done: true }, { name: "Aperture", minutes: 18, done: true }, { name: "Shutter speed", minutes: 15 }, { name: "Composition", minutes: 22 }, { name: "Your first series", minutes: 40 }] }),
  Pipeline: card("Pipeline", "Deals by stage, with what each stage is worth.", [{ deal: "Harbour Foods", stage: "Qualified", amount: 42000 }, { deal: "Alder Clinic", stage: "Qualified", amount: 18000 }, { deal: "Brightside", stage: "Proposal", amount: 64000 }, { deal: "Mosaic Labs", stage: "Proposal", amount: 27000 }, { deal: "Fernhill", stage: "Contract", amount: 38000 }], { unit: "USD" }),
  Person: card("Person", "Someone to know or reach.", { name: "Amara Osei", title: "Head of Operations", company: "Harbour Foods", email: "amara@harbourfoods.example", phone: "+44 20 7946 0102", location: "Bristol", since: "2021-09-01" }),
  Pass: card("Pass", "A ticket to a concert, a match or a film.", { event: "The Night Orchestra", venue: "Colston Hall, Bristol", date: "2026-06-19T19:30", section: "Stalls", row: "F", seat: "12", gate: "2", holder: "Dana Whitfield", ticket: "NO-88213" }),
  Match: card("Match", "Two sides and the score.", { home: "Harbour City", away: "North End", homeScore: 98, awayScore: 91, status: "Final", league: "City League", quarters: [{ home: 22, away: 25 }, { home: 27, away: 20 }, { home: 21, away: 24 }, { home: 28, away: 22 }] }),
  Rota: card("Rota", "Who works when. It adds up the hours.", [{ name: "Amara", role: "Front desk", shifts: [{ day: "Mon", start: "08:00", end: "16:00" }, { day: "Tue", start: "08:00", end: "16:00" }, { day: "Thu", start: "12:00", end: "20:00" }] }, { name: "Ravi", role: "Kitchen", shifts: [{ day: "Mon", start: "16:00", end: "00:30" }, { day: "Wed", start: "16:00", end: "00:30" }] }, { name: "Mina", role: "Kitchen", shifts: [{ day: "Tue", start: "10:00", end: "18:30" }, { day: "Wed", start: "10:00", end: "18:30" }, { day: "Thu", start: "10:00", end: "14:00" }] }]),
  Poll: card("Poll", "What people chose, with the shares worked out.", { question: "Where should the team meet in autumn?", closes: "2026-06-10", options: [{ name: "Lisbon", votes: 18 }, { name: "Edinburgh", votes: 11 }, { name: "Ghent", votes: 7 }] }),
  Design: {
    use: "A card the model designs: it says what goes beside what, and which field plays which part.",
    data: { trip: { name: "Four days in Lisbon", when: "2026-06-12", status: "Booked", spent: 1180, budget: 1600, currency: "EUR", daily: [140, 310, 260, 290, 180], stops: [{ place: "Alfama", plan: "Walk up before the heat", cost: 0 }, { place: "Belém", plan: "Tower, then custard tarts", cost: 24 }, { place: "Sintra", plan: "Day trip by train", cost: 62 }] } },
    node: {
      type: "Design",
      props: {
        data: { path: "/trip" },
        layout: [
          [{ title: "name" }, { pill: "status" }],
          {
            split: [
              [{ figure: "spent", label: "Spent so far" }, { bar: "spent", of: "budget", label: "Of the budget", unit: "EUR" }],
              [{ quiet: "when", label: "From" }, { curve: "daily", label: "Spent each day", unit: "EUR" }],
            ],
          },
          { each: "stops", show: [[[{ title: "place" }, { quiet: "plan" }], { text: "cost", unit: "EUR" }]] },
        ],
      },
    },
  },
};
