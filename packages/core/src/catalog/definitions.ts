/**
 * The definitions every renderer shares: what the model may emit, how each prop is checked, which
 * props must be bound to the host's data. React and Angular draw these components their own way,
 * and validate them the same way. React keeps its own copy beside each component, so that its first load
 * holds one and not two; `shared-definitions.test.ts` fails when the copies differ.
 */
import type { ComponentDefinition, StandardSchemaV1 } from "../registry/index.js";
import { actionRef, s, type Schema } from "./schema.js";

const tone = <const T extends string>(...v: readonly T[]) => s.literal(...v).optional();
const gap = () => s.literal("sm", "md", "lg").optional();
/** A shared selection: the state key that holds the chosen id, and the id chosen at first. */
const pick = { selectKey: s.string().optional(), defaultSelected: s.any().optional() };
const xy = s.object({ title: s.string(), data: s.array(s.any()), x: s.string(), y: s.array(s.string()), unit: s.string().optional(), labels: s.array(s.string()).optional(), xLabel: s.string().optional(), ...pick });
const chart = { bindable: ["data", "defaultSelected"], requiresBinding: ["data"], a11y: { nameProp: "title", requiresTextAlternative: true } } as const;
const named = { nameProp: "label" } as const;
const choice = { label: s.string(), options: s.array(s.any()), stateKey: s.string(), defaultValue: s.any().optional() };
const range = { label: s.string(), min: s.number(), max: s.number(), step: s.number().optional(), stateKey: s.string(), defaultValue: s.number().optional(), unit: s.string().optional() };
const toggle = { label: s.string(), stateKey: s.string(), defaultValue: s.boolean().optional() };
const container = <P extends Schema>(type: string, props: P) => ({ type, role: "layout", props, children: "any", bindable: [] }) as const;

export const standardDefinitions = {
  Heading: { type: "Heading", role: "text", props: s.object({ text: s.string(), level: s.literal(2, 3, 4).optional() }), bindable: ["text"] },
  Text: { type: "Text", role: "text", props: s.object({ text: s.string(), tone: tone("default", "muted", "strong") }), bindable: ["text"] },
  Callout: { type: "Callout", role: "text", props: s.object({ title: s.string().optional(), text: s.string(), tone: tone("info", "success", "warning", "danger") }) },
  Markdown: { type: "Markdown", role: "text", props: s.object({ text: s.string() }), bindable: ["text"] },
  Citation: { type: "Citation", role: "text", props: s.object({ label: s.string(), href: s.string().optional(), source: s.string().optional() }), urlProps: ["href"] },
  CodeBlock: { type: "CodeBlock", role: "text", props: s.object({ code: s.string(), language: s.string().optional(), title: s.string().optional() }), bindable: ["code"] },
  Stack: container("Stack", s.object({ gap: gap() })),
  Row: container("Row", s.object({ gap: gap(), align: s.literal("start", "center", "end").optional(), justify: s.literal("start", "center", "end", "between").optional() })),
  Grid: container("Grid", s.object({ columns: s.number().optional(), lead: s.boolean().optional() })),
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
    props: s.object({ caption: s.string(), rows: s.array(s.any()).optional(), columns: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional(), align: s.literal("start", "end").optional(), group: s.boolean().optional() })), rowKey: s.string().optional(), groupBy: s.string().optional(), ...pick }),
    bindable: ["rows", "defaultSelected"],
    requiresBinding: ["rows"],
    a11y: { nameProp: "caption" },
  },
  KeyValue: { type: "KeyValue", role: "data", props: s.object({ title: s.string().optional(), data: s.any(), fields: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional() })).optional() }), bindable: ["data"], requiresBinding: ["data"] },
  Progress: { type: "Progress", role: "data", props: s.object({ label: s.string(), value: s.nullableNumber().optional(), max: s.number().optional(), unit: s.string().optional() }), bindable: ["value", "max"], requiresBinding: ["value", "max"] },
  Calculation: {
    type: "Calculation",
    role: "data",
    props: s.object({ label: s.string(), stateKey: s.string(), how: s.literal("add", "subtract", "multiply", "divide", "min", "max"), terms: s.array(s.object({ label: s.string(), value: s.any().optional(), unit: s.string().optional() })), unit: s.string().optional(), note: s.string().optional() }),
    bindable: ["terms"],
    a11y: { nameProp: "label" },
  },
  LineChart: { type: "LineChart", role: "data", props: xy, ...chart },
  BarChart: { type: "BarChart", role: "data", props: xy, ...chart },
  DonutChart: { type: "DonutChart", role: "data", props: s.object({ title: s.string(), data: s.array(s.any()), label: s.string(), value: s.string(), unit: s.string().optional(), ...pick }), ...chart },
  Sparkline: { type: "Sparkline", role: "data", props: s.object({ label: s.string(), data: s.array(s.any()), y: s.string(), unit: s.string().optional() }), bindable: ["data"], requiresBinding: ["data"] },
  // Controls write local state under their stateKey; anything bound to that key follows.
  Select: { type: "Select", role: "interactive", props: s.object(choice), bindable: ["options", "defaultValue"], a11y: named },
  Segmented: { type: "Segmented", role: "interactive", props: s.object(choice), bindable: ["options", "defaultValue"], a11y: named },
  Slider: { type: "Slider", role: "interactive", props: s.object(range), bindable: ["min", "max", "defaultValue"], a11y: named },
  Stepper: { type: "Stepper", role: "interactive", props: s.object(range), bindable: ["min", "max", "defaultValue"], a11y: named },
  Checkbox: { type: "Checkbox", role: "interactive", props: s.object(toggle), a11y: named },
  Switch: { type: "Switch", role: "interactive", props: s.object(toggle), a11y: named },
  TextField: { type: "TextField", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), kind: s.literal("text", "multiline", "number", "date", "time", "datetime-local").optional(), defaultValue: s.string().optional(), placeholder: s.string().optional() }), bindable: ["defaultValue"], a11y: named },
  Choices: {
    type: "Choices",
    role: "interactive",
    props: s.object({ label: s.string(), options: s.array(s.any()).optional(), stateKey: s.string(), valueKey: s.string(), labelKey: s.string().optional(), detailKey: s.string().optional(), amountKey: s.string().optional(), unit: s.string().optional(), amountLabel: s.string().optional(), defaultValue: s.any().optional() }),
    bindable: ["options", "defaultValue"],
    requiresBinding: ["options"],
    a11y: named,
  },
  // These two run an action the host registered, and nothing else.
  Button: { type: "Button", role: "interactive", props: s.object({ label: s.string(), onPress: actionRef(), variant: s.literal("primary", "secondary", "danger").optional() }), actionProps: ["onPress"], a11y: named },
  Form: {
    type: "Form",
    role: "interactive",
    props: s.object({ title: s.string().optional(), submitLabel: s.string().optional(), onSubmit: actionRef() }),
    children: ["Select", "Slider", "Checkbox", "TextField", "Segmented", "Switch", "Stepper", "Choices", "Text", "Callout", "Stack", "Row"],
    actionProps: ["onSubmit"],
  },
  Ranking: { type: "Ranking", role: "data", props: s.object({ title: s.string(), data: s.array(s.any()).optional(), label: s.string(), value: s.string(), unit: s.string().optional(), change: s.string().optional(), changeUnit: s.string().optional(), ...pick }), bindable: ["data", "defaultSelected"], requiresBinding: ["data"], a11y: { nameProp: "title" } },
  Gauge: { type: "Gauge", role: "data", props: s.object({ label: s.string(), value: s.nullableNumber().optional(), max: s.number().optional(), unit: s.string().optional() }), bindable: ["value", "max"], requiresBinding: ["value", "max"], a11y: named },
  Steps: { type: "Steps", role: "planning", props: s.object({ title: s.string().optional(), items: s.array(s.any()).optional(), labelKey: s.string(), statusKey: s.string(), detailKey: s.string().optional() }), bindable: ["items"], requiresBinding: ["items"] },
  // An image loads only from an origin the host allows; anywhere else its text stands in.
  Image: { type: "Image", role: "media", props: s.object({ src: s.string(), alt: s.string(), caption: s.string().optional(), size: s.literal("small", "medium").optional() }), urlProps: ["src"], bindable: ["src"], allowBoundUrl: true, a11y: { nameProp: "alt", requiresTextAlternative: true } },
  Checklist: { type: "Checklist", role: "planning", props: s.object({ title: s.string().optional(), items: s.array(s.any()), labelKey: s.string(), doneKey: s.string() }), bindable: ["items"], requiresBinding: ["items"] },
  Timeline: { type: "Timeline", role: "planning", props: s.object({ title: s.string().optional(), items: s.array(s.any()), labelKey: s.string(), dateKey: s.string() }), bindable: ["items"], requiresBinding: ["items"] },
} as const satisfies Record<string, ComponentDefinition>;

export type StandardType = keyof typeof standardDefinitions;

/** What a shared component is given once its props have passed: pointers are values by then, and a figure the data lacks is undefined. */
export type StandardProps<T extends StandardType> = StandardSchemaV1.InferOutput<(typeof standardDefinitions)[T]["props"]>;
