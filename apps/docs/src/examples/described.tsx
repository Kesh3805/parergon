import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { describeData } from "@parergon/react/describe";

const result = {
  currency: "GBP",
  total_cost: 310.6,
  months: [
    { month: "2026-01", cost: 96.4 },
    { month: "2026-02", cost: 84.1 },
    { month: "2026-03", cost: 71.2 },
    { month: "2026-04", cost: 58.9 },
  ],
};

// Your data does not change while the words stream in, so describe it once.
const descriptors = describeData(result);

export default function Described() {
  return (
    <ParergonProvider>
      <ParergonMessage message="Heating costs less every month." data={result} descriptors={descriptors} />
    </ParergonProvider>
  );
}
