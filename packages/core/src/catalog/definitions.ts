/**
 * The definitions every renderer shares: what the model may emit, how each prop is checked, which
 * props must be bound to the host's data. React and Angular draw these components their own way,
 * and validate them the same way, because the definitions live here, once.
 */
import type { ComponentDefinition } from "../registry/index.js";
import { s } from "./schema.js";

const tone = (...v: string[]) => s.literal(...v).optional();
const gap = () => s.literal("sm", "md", "lg").optional();
/** A shared selection: the state key that holds the chosen id, and the id chosen at first. */
const pick = { selectKey: s.string().optional(), defaultSelected: s.any().optional() };
const xy = s.object({ title: s.string(), data: s.array(s.any()), x: s.string(), y: s.array(s.string()), unit: s.string().optional(), labels: s.array(s.string()).optional(), xLabel: s.string().optional(), ...pick });
const chart = { bindable: ["data", "defaultSelected"], requiresBinding: ["data"], a11y: { nameProp: "title", requiresTextAlternative: true } } as const;
const container = (type: string, props: ReturnType<typeof s.object>): ComponentDefinition => ({ type, role: "layout", props, children: "any", bindable: [] });

export const standardDefinitions = {
  Heading: { type: "Heading", role: "text", props: s.object({ text: s.string(), level: s.literal(2, 3, 4).optional() }), bindable: ["text"] },
  Text: { type: "Text", role: "text", props: s.object({ text: s.string(), tone: tone("default", "muted", "strong") }), bindable: ["text"] },
  Callout: { type: "Callout", role: "text", props: s.object({ title: s.string().optional(), text: s.string(), tone: tone("info", "success", "warning", "danger") }) },
  Stack: container("Stack", s.object({ gap: gap() })),
  Row: container("Row", s.object({ gap: gap(), align: s.literal("start", "center", "end").optional(), justify: s.literal("start", "center", "end", "between").optional() })),
  Grid: container("Grid", s.object({ columns: s.number().optional() })),
  Card: container("Card", s.object({ title: s.string().optional() })),
  Section: container("Section", s.object({ title: s.string().optional() })),
  Tabs: { type: "Tabs", role: "layout", props: s.object({ labels: s.array(s.string()), stateKey: s.string().optional(), defaultValue: s.number().optional() }), children: "any" },
  Accordion: container("Accordion", s.object({ title: s.string(), open: s.boolean().optional() })),
  Divider: { type: "Divider", role: "layout", props: s.object({}) },
  Kpi: {
    type: "Kpi",
    role: "data",
    props: s.object({ label: s.string(), value: s.nullableNumber().optional(), unit: s.string().optional(), delta: s.nullableNumber().optional(), deltaLabel: s.string().optional(), goodWhen: s.literal("up", "down").optional() }),
    bindable: ["value", "delta", "unit"],
    requiresBinding: ["value", "delta"],
    a11y: { nameProp: "label" },
  },
  Table: {
    type: "Table",
    role: "data",
    props: s.object({ caption: s.string(), rows: s.array(s.any()).optional(), columns: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional(), align: s.literal("start", "end").optional() })), rowKey: s.string().optional(), ...pick }),
    bindable: ["rows", "defaultSelected"],
    requiresBinding: ["rows"],
    a11y: { nameProp: "caption" },
  },
  KeyValue: { type: "KeyValue", role: "data", props: s.object({ title: s.string().optional(), data: s.any(), fields: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional() })).optional() }), bindable: ["data"], requiresBinding: ["data"] },
  Progress: { type: "Progress", role: "data", props: s.object({ label: s.string(), value: s.nullableNumber().optional(), max: s.number().optional(), unit: s.string().optional() }), bindable: ["value", "max"], requiresBinding: ["value", "max"] },
  Calculation: {
    type: "Calculation",
    role: "data",
    description:
      "A figure worked out in the open. how: add, subtract, multiply, divide (first by the rest), min, max. terms: 2-8 { label, value, unit? }; value is a binding or { state } (a control's or another Calculation's). A switch is 1 or 0. stateKey: where the result goes. unit: the result's.",
    props: s.object({ label: s.string(), stateKey: s.string(), how: s.literal("add", "subtract", "multiply", "divide", "min", "max"), terms: s.array(s.object({ label: s.string(), value: s.any().optional(), unit: s.string().optional() })), unit: s.string().optional(), note: s.string().optional() }),
    bindable: ["terms"],
    a11y: { nameProp: "label" },
  },
  LineChart: { type: "LineChart", role: "data", props: xy, ...chart },
  BarChart: { type: "BarChart", role: "data", props: xy, ...chart },
  DonutChart: { type: "DonutChart", role: "data", props: s.object({ title: s.string(), data: s.array(s.any()), label: s.string(), value: s.string(), unit: s.string().optional(), ...pick }), ...chart },
  Sparkline: { type: "Sparkline", role: "data", props: s.object({ label: s.string(), data: s.array(s.any()), y: s.string(), unit: s.string().optional() }), bindable: ["data"], requiresBinding: ["data"] },
} as const satisfies Record<string, ComponentDefinition>;

export type StandardType = keyof typeof standardDefinitions;
