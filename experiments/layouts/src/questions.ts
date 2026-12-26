/**
 * Twenty ordinary questions, each with a result shaped as a tool would return it and the words a model might say
 * with it. The figures are sample data, near enough to be read as real and not to be relied on.
 */
import type { Fixes } from "@parergon/react/describe";

export interface Question {
  readonly id: string;
  readonly ask: string;
  readonly text: string;
  readonly result: unknown;
  readonly fixes?: Fixes;
}

const months = (from: number, values: readonly number[]) => values.map((v, i) => [`${2025 + Math.floor((from + i - 1) / 12)}-${String(((from + i - 1) % 12) + 1).padStart(2, "0")}`, v] as const);
const team = (position: number, name: string, played: number, goal_difference: number, points: number) => ({ position, team: name, played, goal_difference, points });

const budget = (rows: Record<string, number>) => ({ budget: [...Object.entries(rows).map(([category, monthly_usd]) => ({ category, monthly_usd })), { category: "Total", monthly_usd: Object.values(rows).reduce((a, b) => a + b, 0) }] });

export const questions: readonly Question[] = [
  {
    id: "phones",
    ask: "Compare three phones for someone who mostly takes photos",
    text: "**The Pixel 10 fits best**: it is the only one here with a long zoom, and the cheapest of the three.",
    result: {
      phones: [
        { phone: "Pixel 10", strongest_at: "Zoom: a 5× telephoto lens, and dependable point-and-shoot results", trade_off: "Smaller main and ultrawide sensors than the model before it" },
        { phone: "iPhone 17", strongest_at: "Consistent everyday shots, a strong ultrawide, and the best video", trade_off: "No long zoom: 2× is a crop of the main camera" },
        { phone: "Galaxy S25", strongest_at: "Three lenses that cover most scenes, with a real 3× zoom", trade_off: "Loses fine detail in low light, and colours run warm" },
      ],
    },
  },
  {
    id: "weather",
    ask: "What's the weather in Lisbon this week?",
    text: "**Mild and mostly dry**, around 16° by day. Sunday is the one to plan around.",
    result: {
      location: { name: "Lisbon", country: "Portugal", latitude: 38.72, longitude: -9.14, timezone: "Europe/Lisbon" },
      daily: [
        { date: "2026-12-24", high: 16, low: 9, rain_chance_pct: 5, conditions: "Sunny" },
        { date: "2026-12-25", high: 17, low: 10, rain_chance_pct: 5, conditions: "Sunny" },
        { date: "2026-12-26", high: 16, low: 11, rain_chance_pct: 15, conditions: "Partly cloudy" },
        { date: "2026-12-27", high: 15, low: 12, rain_chance_pct: 60, conditions: "Showers" },
        { date: "2026-12-28", high: 15, low: 8, rain_chance_pct: 20, conditions: "Partly cloudy" },
        { date: "2026-12-29", high: 16, low: 7, rain_chance_pct: 5, conditions: "Sunny" },
        { date: "2026-12-30", high: 16, low: 7, rain_chance_pct: 5, conditions: "Sunny" },
      ],
    },
    fixes: { "/daily/*/high": { unit: "°C" }, "/daily/*/low": { unit: "°C" } },
  },
  {
    id: "stock",
    ask: "How has this stock done over the past year?",
    text: "**Down about a quarter over the year**, with most of the fall since August.",
    result: {
      symbol: "NWND",
      name: "Northwind Semiconductors",
      exchange: "NASDAQ",
      quote: { currency: "USD", price: 140.81, change_1y_pct: -25.1, high_52w: 201.4, low_52w: 128.36 },
      history: months(1, [187.87, 183.2, 176.94, 181.3, 189.02, 196.4, 201.1, 188.75, 171.2, 163.48, 149.9, 140.81]).map(([month, close]) => ({ month, close, currency: "USD" })),
    },
  },
  {
    id: "league",
    ask: "League table and this weekend's fixtures",
    text: "**Arsenal lead by six points** going into the weekend.",
    result: {
      standings: [team(1, "Arsenal", 16, 14, 37), team(2, "Manchester City", 16, 11, 31), team(3, "Brighton", 16, 21, 30), team(4, "Liverpool", 16, 7, 29), team(5, "Leeds United", 16, 10, 27), team(6, "Brentford", 16, 5, 27), team(7, "Aston Villa", 16, 6, 25), team(8, "Newcastle United", 16, 4, 25)],
      fixtures: [
        { date: "2026-12-26", kick_off: "12:30", home: "Aston Villa", away: "Leeds United" },
        { date: "2026-12-26", kick_off: "15:00", home: "Fulham", away: "Brighton" },
        { date: "2026-12-26", kick_off: "17:30", home: "Hull City", away: "Liverpool" },
        { date: "2026-12-26", kick_off: "20:00", home: "Newcastle United", away: "Manchester City" },
        { date: "2026-12-27", kick_off: "14:00", home: "Coventry City", away: "Chelsea" },
        { date: "2026-12-27", kick_off: "19:00", home: "Crystal Palace", away: "Arsenal" },
      ],
    },
  },
  {
    id: "trip",
    ask: "Plan three days in Kyoto for two people who like food and gardens",
    text: "**One area a day**, so little time goes on trains. Book the Katsura villa first: it fills weeks ahead.",
    result: {
      itinerary: [
        { day: "Day 1: Arashiyama", time: "Morning", plan: "Bamboo grove early, then the Okochi Sanso garden for its views over the valley" },
        { day: "Day 1: Arashiyama", time: "Lunch", plan: "A seasonal set meal by the river" },
        { day: "Day 1: Arashiyama", time: "Afternoon", plan: "A slow riverside walk, with a stop for matcha" },
        { day: "Day 2: Nanzenji", time: "Morning", plan: "Murin-an, a small garden with a stream running through it" },
        { day: "Day 2: Nanzenji", time: "Lunch", plan: "Simmered tofu, which this district is known for" },
        { day: "Day 2: Nanzenji", time: "Afternoon", plan: "Heian Shrine and its late-flowering cherry trees" },
        { day: "Day 3: Centre", time: "Morning", plan: "Nishiki Market for pickles, sweets and knives" },
        { day: "Day 3: Centre", time: "Afternoon", plan: "The Katsura villa and its strolling garden" },
        { day: "Day 3: Centre", time: "Evening", plan: "A kaiseki dinner near Pontocho" },
      ],
    },
  },
  {
    id: "recipe",
    ask: "A simple Thai green curry for four",
    text: "**About 35 minutes, one pan.** Taste the paste first: brands differ a lot in heat.",
    result: {
      recipe: { title: "Thai green curry", serves: 4, total_minutes: 35, difficulty: "Easy" },
      ingredients: [
        { ingredient: "Green curry paste", amount: "4 tbsp" },
        { ingredient: "Coconut milk", amount: "400 ml" },
        { ingredient: "Chicken thighs, sliced", amount: "500 g" },
        { ingredient: "Green beans, halved", amount: "150 g" },
        { ingredient: "Fish sauce", amount: "1 tbsp" },
        { ingredient: "Thai basil", amount: "A handful" },
      ],
      method: [
        { step: 1, instruction: "Heat a little oil over medium heat and fry the paste for a minute, until it smells fragrant." },
        { step: 2, instruction: "Stir in half the coconut milk and let it bubble until the oil starts to separate." },
        { step: 3, instruction: "Add the chicken and cook for five minutes, then pour in the rest of the milk." },
        { step: 4, instruction: "Add the beans and simmer for eight minutes, until the chicken is cooked through." },
        { step: 5, instruction: "Take it off the heat, season with fish sauce, and stir in the basil." },
      ],
    },
  },
  {
    id: "tube",
    ask: "How do I change a bike inner tube?",
    text: "**Allow twenty minutes the first time.** You need tyre levers, a pump and a tube of the right size.",
    result: {
      steps: [
        { step: 1, title: "Take the wheel off", detail: "Shift to the smallest cog, open the brake and release the lever or nuts." },
        { step: 2, title: "Lift off one side of the tyre", detail: "Hook a lever under the edge, clip it to a spoke, and work a second one round." },
        { step: 3, title: "Find what caused it", detail: "Run a cloth round the inside of the tyre for glass or a thorn before fitting the new tube." },
        { step: 4, title: "Fit the new tube", detail: "Add a little air so it holds its shape, put the valve through first, then tuck the rest in." },
        { step: 5, title: "Seat the tyre and pump it up", detail: "Push the edge back with your thumbs, check nothing is pinched, then inflate." },
      ],
    },
  },
  {
    id: "rent",
    ask: "Should I rent or buy if I might move in four years?",
    text: "**Renting comes out ahead over four years**, mostly because buying and selling cost so much. Past about seven, it turns round.",
    result: {
      costs_over_4_years: [
        { cost: "Rent or interest", rent_usd: 96000, buy_usd: 88400 },
        { cost: "Buying and selling", rent_usd: 0, buy_usd: 38200 },
        { cost: "Taxes and upkeep", rent_usd: 1200, buy_usd: 31600 },
        { cost: "Growth in value", rent_usd: 0, buy_usd: -44900 },
        { cost: "Return on the deposit", rent_usd: -17300, buy_usd: 0 },
        { cost: "Total", rent_usd: 79900, buy_usd: 113300 },
      ],
    },
  },
  {
    id: "apollo",
    ask: "Timeline of the Apollo program",
    text: "**Eight years from promise to landing**, then five more landings in three and a half.",
    result: {
      timeline: [
        { date: "1961-05-25", event: "The goal is set", detail: "Kennedy asks Congress for a crewed landing before the decade is out." },
        { date: "1967-01-27", event: "Apollo 1 fire", detail: "Three astronauts die in a ground test. The spacecraft is redesigned." },
        { date: "1968-12-21", event: "Apollo 8", detail: "The first people to orbit the Moon." },
        { date: "1969-07-20", event: "Apollo 11", detail: "The first landing, in the Sea of Tranquility." },
        { date: "1970-04-13", event: "Apollo 13", detail: "An oxygen tank fails on the way. The crew returns safely." },
        { date: "1972-12-14", event: "Apollo 17", detail: "The last crew leaves the surface." },
      ],
    },
  },
  {
    id: "museums",
    ask: "Best museums in Berlin for a rainy day",
    text: "**The Technikmuseum if you want a whole day indoors.** The Neues Museum is the classic choice, and shorter.",
    result: {
      count: 4,
      places: [
        { name: "Deutsches Technikmuseum", best_for: "A full day: trains, aircraft, ships and a hands-on science centre next door", closes: "17:30", entry_eur: 12, rating: 4.6 },
        { name: "Neues Museum", best_for: "Egyptian and prehistoric collections in a beautiful building", closes: "18:00", entry_eur: 14, rating: 4.6 },
        { name: "Jewish Museum", best_for: "A thoughtful visit, where the building is part of the story", closes: "18:00", entry_eur: 10, rating: 4.5 },
        { name: "DDR Museum", best_for: "Everyday life in East Germany, with plenty to touch", closes: "21:00", entry_eur: 13.5, rating: 4.3 },
      ],
    },
  },
  {
    id: "person",
    ask: "Who was Hedy Lamarr?",
    text: "**An Austrian-born Hollywood actor and an inventor.** With the composer George Antheil she patented a way to stop radio-guided torpedoes being jammed. The Navy did not use it in the war, but the idea anticipated later radio systems.",
    result: { person: { born: "1914-11-09", died: "2000-01-19", known_for: "Algiers, Samson and Delilah, frequency hopping", patent: "US 2,292,387" } },
  },
  {
    id: "budget",
    ask: "A monthly budget on $4,500 take-home",
    text: "**This leaves $540 a month to save**, with rent at 30% of what comes in.",
    result: budget({ Rent: 1350, Groceries: 450, Transport: 450, Utilities: 220, Health: 250, "Phone and internet": 100, Household: 250, "Eating out": 250, "Travel and fun": 390, "Debt payments": 250, Savings: 540 }),
  },
  {
    id: "budget-rent",
    ask: "Make that work if rent is $1,900",
    text: "**It still works, with $400 saved.** The cuts come from eating out, travel and transport.",
    result: budget({ Rent: 1900, Groceries: 420, Transport: 380, Utilities: 220, Health: 250, "Phone and internet": 100, Household: 200, "Eating out": 150, "Travel and fun": 230, "Debt payments": 250, Savings: 400 }),
  },
  {
    id: "population",
    ask: "World population by decade since 1950, as a chart",
    text: "**It has tripled in seventy years**, and the last steps are no larger than the ones before.",
    result: { population: [2.49, 3.02, 3.69, 4.44, 5.33, 6.17, 7.02, 7.89].map((billions, i) => ({ year: 1950 + i * 10, billions })) },
  },
  {
    id: "weekend",
    ask: "A weekend in Porto in May: the weather, what to see, and the cost?",
    text: "**Good walking weather, and about €600 for two** without flights. The hotel is most of it.",
    result: {
      climate: { month: "May", typical_high_c: 20, typical_low_c: 12, rainy_days: 9 },
      sights: [
        { sight: "Ribeira and the Dom Luís I bridge", why: "The old riverside, best walked across the upper deck near sunset" },
        { sight: "Livraria Lello", why: "A carved bookshop from 1906; book a slot to skip the queue" },
        { sight: "Serralves", why: "A modern art museum in a large park, with a treetop walk" },
      ],
      costs: [
        { item: "Two nights in a hotel", cost_eur: 340 },
        { item: "Food and drink", cost_eur: 170 },
        { item: "Entry and a port tasting", cost_eur: 68 },
        { item: "Metro and trams", cost_eur: 22 },
      ],
    },
  },
  {
    id: "cars",
    ask: "Compare three electric cars on price, range and charging",
    text: "**The Model 3 is cheapest and goes furthest; the Ioniq 6 charges fastest.** The i4 costs much more and leads on neither.",
    result: {
      cars: [
        { car: "Tesla Model 3", price_usd: 36990, range_miles: 363, charge_10_80_minutes: 27, note: "Largest charging network" },
        { car: "Hyundai Ioniq 6", price_usd: 37850, range_miles: 342, charge_10_80_minutes: 18, note: "Needs a 350 kW charger for its best time" },
        { car: "BMW i4", price_usd: 57900, range_miles: 333, charge_10_80_minutes: 30, note: "The most finished cabin" },
      ],
    },
  },
  {
    id: "cars-run",
    ask: "Which is cheapest to run? Drop the BMW",
    text: "**The Model 3, by a little.** The Ioniq 6 includes its first three years of servicing, which nearly closes the gap.",
    result: {
      running_costs_per_year: [
        { car: "Tesla Model 3", electricity_usd: 612, servicing_usd: 180, insurance_usd: 1950 },
        { car: "Hyundai Ioniq 6", electricity_usd: 663, servicing_usd: 60, insurance_usd: 2040 },
      ],
    },
  },
  {
    id: "company",
    ask: "Give me an overview of a streaming company",
    text: "**Subscriptions bring in nearly nine tenths of revenue**, and the business is now steadily profitable.",
    result: {
      company: { name: "Wavelength", founded: 2008, headquarters: "Stockholm", employees: 7300 },
      metrics: { monthly_users_millions: 788, subscribers_millions: 304 },
      revenue: [
        { quarter: "2025-Q3", revenue: 4272.5, operating_income: 582.1, currency: "EUR" },
        { quarter: "2025-Q4", revenue: 4531.2, operating_income: 701.4, currency: "EUR" },
        { quarter: "2026-Q1", revenue: 4478.6, operating_income: 659.3, currency: "EUR" },
        { quarter: "2026-Q2", revenue: 4690.4, operating_income: 712.8, currency: "EUR" },
        { quarter: "2026-Q3", revenue: 4850.9, operating_income: 764.2, currency: "EUR" },
      ],
    },
  },
  {
    id: "everest",
    ask: "How tall is Mount Everest?",
    text: "**8,848.86 metres** above sea level, by the survey China and Nepal agreed in 2020.",
    result: { height_m: 8848.86 },
  },
  {
    id: "mortgage",
    ask: "How have mortgage rates changed since 2019?",
    text: "**They fell to under 3%, then more than doubled.** They have eased since, and are still well above 2021.",
    result: { rates: [3.94, 3.11, 2.96, 5.34, 6.81, 6.72, 6.6, 6.21].map((average_rate_pct, i) => ({ year: 2019 + i, average_rate_pct })) },
  },
];
