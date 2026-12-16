import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { designCatalog, type Part } from "@parergon/react/packs";

const data = {
  plan: {
    name: "Three days, one splurge",
    spent: 310,
    budget: 450,
    stops: [
      { place: "Alfama", plan: "Walk up before the heat", cost: 0 },
      { place: "Belém", plan: "The tower, then custard tarts", cost: 48 },
      { place: "Sintra", plan: "Day trip by train, lunch booked", cost: 262 },
    ],
  },
};

// What a model sends: fields and places, no figures.
const layout: Part = [
  { title: "name" },
  { bar: "spent", of: "budget", label: "Of the budget", unit: "EUR" },
  { each: "stops", show: [[[{ title: "place" }, { quiet: "plan" }], { text: "cost", unit: "EUR" }]] },
];

const surface = { id: "s", revision: 0, rootId: "card", nodes: { card: { id: "card", type: "Design", props: { data: { path: "/plan" }, layout } } } };

export default function Designed() {
  return (
    <ParergonProvider registry={designCatalog}>
      <ParergonMessage message={{ id: "plan", parts: [{ type: "surface", id: "s", surface }] }} data={data} />
    </ParergonProvider>
  );
}
