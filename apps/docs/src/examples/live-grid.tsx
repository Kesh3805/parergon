import { changeRows, createFeed } from "@parergon/react/feed";
import { KeepPlace, ParergonGrid, workOut, type GridField } from "@parergon/react/grid";
import { useState } from "react";

type Load = { id: string; carrier: string; cost: number | null | "withheld"; note: string };
type Event = { seq: number; loads?: Load[]; added?: Load[]; changed?: (Partial<Load> & { id: string })[]; removed?: string[] };

// The app's own events, made up. The fourth arrives before the third, and the second arrives twice.
const load = (id: string, carrier: string, cost: Load["cost"], note: string): Load => ({ id, carrier, cost, note });
const first: Event = { seq: 1, loads: [load("L-1", "Baltic", 5100, "Seal does not match."), load("L-2", "Sirocco", null, "Waiting for the invoice."), load("L-3", "Baltic", "withheld", "Rate under dispute."), load("L-4", "Pampas", 3300, "Axle repair.")] };
const second: Event = { seq: 2, changed: [{ id: "L-2", cost: 1800 }] };
const steps: Event[][] = [[second], [{ seq: 4, added: [load("L-5", "Tundra", 900, "Joined at the border.")] }], [{ seq: 3, removed: ["L-1"] }, second]];

const feed = createFeed<Event, { loads: readonly Load[] }>({
  place: (event) => ({ id: "answer", seq: event.seq }),
  start: { loads: [] },
  apply: (now, event) => ({ loads: event.loads ?? changeRows(now.loads ?? [], "id", event) }),
  isLast: () => false,
});

const fields: GridField[] = [
  { key: "id", label: "Load", semantic: "category" },
  { key: "carrier", label: "Carrier", semantic: "category" },
  { key: "cost", label: "Cost", semantic: "money", unit: "USD" },
];

export default function LiveGrid() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(() => feed.add(feed.empty, first));
  const { loads } = answers[0]!.value;
  const next = () => {
    setAnswers((all) => steps[step]!.reduce(feed.add, all));
    setStep(step + 1);
  };
  return (
    <KeepPlace>
      <div className="stack">
        <ParergonGrid
          id="loads"
          title="Loads"
          fields={fields}
          data={loads}
          rowId="id"
          search
          checkboxes
          words={{ null: "Not reported", withheld: "Withheld" }}
          details={(row) => loads[row]!.note}
          summary={({ table, rows }) => {
            const cost = workOut(table, "cost", rows, "sum");
            return (
              <p>
                <b>{cost.text}</b> {cost.how}
              </p>
            );
          }}
        />
        <button type="button" onClick={next} disabled={step === steps.length}>
          {step === steps.length ? "Everything has arrived" : "Next update"}
        </button>
      </div>
    </KeepPlace>
  );
}
