import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { compose, packs, suggest } from "@parergon/react/packs";

// Whatever your server already returns.
const data = {
  order: {
    orderNumber: "A-2291",
    store: "Kettle & Pine",
    currency: "USD",
    items: [
      { name: "Pour-over kettle", quantity: 1, price: 64 },
      { name: "Paper filters", quantity: 3, price: 6.5 },
    ],
    shipping: 5,
    total: 88.5,
  },
  shipment: {
    carrier: "Northline",
    trackingNumber: "NL 4471 0092",
    status: "Out for delivery",
    events: [
      { time: "2026-06-11T18:20", status: "Left the depot", location: "Leeds" },
      { time: "2026-06-12T07:45", status: "Out for delivery", location: "York" },
    ],
  },
};

const { catalog } = packs.shop;
const best = suggest(data, catalog, 2);

export default function Suggested() {
  return (
    <ParergonProvider registry={catalog}>
      <ParergonMessage message={{ id: "order", parts: [{ type: "surface", id: "s", surface: compose("s", best) }] }} data={data} />
    </ParergonProvider>
  );
}
