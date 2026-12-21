/**
 * Components that show change: they keep their marks when the data moves, so a filter, a slider or a
 * patch reads as one thing becoming another. Figures come from bound data only, as everywhere.
 * Their definitions are here; how they are drawn is in dynamic-parts.tsx, loaded on demand.
 */
import type { CatalogEntry } from "../types.js";
import { later } from "./later.js";
import { s } from "./schema.js";

const [Segmented, Switch, Stepper, Choices, Ranking, Gauge, Steps] = (["Segmented", "Switch", "Stepper", "Choices", "Ranking", "Gauge", "Steps"] as const).map(later);

const named = { nameProp: "label" } as const;

export const dynamicEntries: Record<string, CatalogEntry<never>> = {
  Segmented: {
    definition: { type: "Segmented", role: "interactive", props: s.object({ label: s.string(), options: s.array(s.any()), stateKey: s.string(), defaultValue: s.any().optional() }), bindable: ["options", "defaultValue"], a11y: named },
    component: Segmented as never,
  },
  Switch: {
    definition: { type: "Switch", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), defaultValue: s.boolean().optional() }), a11y: named },
    component: Switch as never,
  },
  Stepper: {
    definition: { type: "Stepper", role: "interactive", props: s.object({ label: s.string(), min: s.number(), max: s.number(), step: s.number().optional(), stateKey: s.string(), defaultValue: s.number().optional(), unit: s.string().optional() }), bindable: ["min", "max", "defaultValue"], a11y: named },
    component: Stepper as never,
  },
  Choices: {
    definition: { type: "Choices", role: "interactive", props: s.object({ label: s.string(), options: s.array(s.any()).optional(), stateKey: s.string(), valueKey: s.string(), labelKey: s.string().optional(), detailKey: s.string().optional(), amountKey: s.string().optional(), unit: s.string().optional(), amountLabel: s.string().optional(), defaultValue: s.any().optional() }), bindable: ["options", "defaultValue"], requiresBinding: ["options"], a11y: named },
    component: Choices as never,
  },
  Ranking: {
    definition: { type: "Ranking", role: "data", props: s.object({ title: s.string(), data: s.array(s.any()).optional(), label: s.string(), value: s.string(), unit: s.string().optional(), change: s.string().optional(), changeUnit: s.string().optional(), selectKey: s.string().optional(), defaultSelected: s.any().optional() }), bindable: ["data", "defaultSelected"], requiresBinding: ["data"], a11y: { nameProp: "title" } },
    component: Ranking as never,
  },
  Gauge: {
    definition: { type: "Gauge", role: "data", props: s.object({ label: s.string(), value: s.nullableNumber().optional(), max: s.number().optional(), unit: s.string().optional() }), bindable: ["value", "max"], requiresBinding: ["value", "max"], a11y: named },
    component: Gauge as never,
  },
  Steps: {
    definition: { type: "Steps", role: "planning", props: s.object({ title: s.string().optional(), items: s.array(s.any()).optional(), labelKey: s.string(), statusKey: s.string(), detailKey: s.string().optional() }), bindable: ["items"], requiresBinding: ["items"] },
    component: Steps as never,
  },
};
