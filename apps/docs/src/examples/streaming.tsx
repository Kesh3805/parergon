import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type StreamEvent } from "@parergon/react";
import { useEffect, useState } from "react";

const registry = registryFromCatalog(defaultCatalog);
const months = [
  { month: "Jan", revenue: 398000 },
  { month: "Feb", revenue: 421000 },
  { month: "Mar", revenue: 446000 },
  { month: "Apr", revenue: 471000 },
  { month: "May", revenue: 489000 },
  { month: "Jun", revenue: 522000 },
];

// Each event has its place in line: seq counts up from 0 within a stream.
const from = { v: 1, messageId: "a1", streamId: "s1" } as const;
const words = "Revenue has **risen every month**. June was the best so far.".split(/(?<= )/);
const events: StreamEvent[] = [
  { ...from, seq: 0, type: "message.start", data: { months } },
  ...words.map((delta, i): StreamEvent => ({ ...from, seq: i + 1, type: "text.delta", partId: "intro", delta })),
  {
    ...from,
    seq: words.length + 1,
    type: "surface.snapshot",
    surface: {
      id: "sales",
      revision: 0,
      rootId: "card",
      nodes: {
        card: { id: "card", type: "Card", props: {}, children: ["total", "trend"] },
        total: { id: "total", type: "Kpi", props: { label: "Half-year revenue", unit: "USD", value: { path: "/months", pipe: [{ sum: "revenue" }] } } },
        trend: { id: "trend", type: "LineChart", props: { title: "By month", unit: "USD", x: "month", y: ["revenue"], data: { path: "/months" } } },
      },
    },
  },
  { ...from, seq: words.length + 2, type: "message.end" },
];

function start(upTo: number) {
  const store = createEngineStore({ registry });
  for (const event of events.slice(0, upTo)) store.dispatch(event);
  return { store, sent: upTo };
}

export default function Streaming() {
  const [run, setRun] = useState(() => start(events.length));
  useEffect(() => {
    // In your app this is your transport. Here it is a timer.
    const timer = setInterval(() => {
      if (run.sent < events.length) run.store.dispatch(events[run.sent++]);
      else clearInterval(timer);
    }, 90);
    return () => clearInterval(timer);
  }, [run]);

  return (
    <ParergonProvider>
      <ParergonMessage store={run.store} messageId="a1" />
      <button type="button" className="replay" onClick={() => setRun(start(0))}>
        Stream it again
      </button>
    </ParergonProvider>
  );
}
