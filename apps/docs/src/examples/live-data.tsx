import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type NormalizedMessageInput } from "@parergon/react";
import { useRef, useState } from "react";

type Order = { id: string; region: string; amount: number };
const next: Order[] = [
  { id: "1043", region: "South", amount: 2900 },
  { id: "1044", region: "West", amount: 1250 },
  { id: "1045", region: "South", amount: 3100 },
];

const message: NormalizedMessageInput = {
  id: "orders",
  data: {
    orders: [
      { id: "1040", region: "North", amount: 4200 },
      { id: "1041", region: "West", amount: 3650 },
      { id: "1042", region: "South", amount: 1800 },
    ],
  },
  parts: [
    {
      type: "surface",
      id: "orders",
      surface: {
        id: "orders",
        revision: 0,
        rootId: "card",
        nodes: {
          card: { id: "card", type: "Card", props: {}, children: ["total", "rows"] },
          total: { id: "total", type: "Kpi", props: { label: "Orders today", unit: "USD", value: { path: "/orders", pipe: [{ sum: "amount" }] } } },
          rows: { id: "rows", type: "Ranking", props: { title: "Largest orders", label: "id", value: "amount", unit: "USD", data: { path: "/orders" } } },
        },
      },
    },
  ],
};

export default function LiveData() {
  const [store] = useState(() => {
    const s = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
    s.setMessage(message);
    return s;
  });
  const orders = useRef(message.data as { orders: Order[] });
  const [left, setLeft] = useState(next.length);

  const add = () => {
    const order = next[next.length - left]!;
    orders.current = { orders: [...orders.current.orders, order] };
    store.setData("orders", orders.current);
    setLeft(left - 1);
  };
  return (
    <ParergonProvider>
      <ParergonMessage store={store} messageId="orders" />
      <button type="button" className="replay" onClick={add} disabled={left === 0}>
        {left > 0 ? "An order comes in" : "No more orders"}
      </button>
    </ParergonProvider>
  );
}
