/**
 * Interactive controls write surface-local state (P07) or dispatch host actions (P08).
 * Native form elements are used for built-in keyboard and screen-reader support.
 */
import type { CatalogEntry } from "../types.js";
import { later } from "./later.js";
import { actionRef, s } from "./schema.js";


const [Select, Slider, TextField, Checkbox, Button, Form] = (["Select", "Slider", "TextField", "Checkbox", "Button", "Form"] as const).map(later);


export { isPlain, optionsOf } from "./options.js";


const option = s.any();

export const interactiveEntries: Record<string, CatalogEntry<never>> = {
  Select: {
    definition: { type: "Select", role: "interactive", props: s.object({ label: s.string(), options: s.array(option), stateKey: s.string(), defaultValue: s.any().optional() }), bindable: ["options", "defaultValue"], a11y: { nameProp: "label" } },
    component: Select as never,
  },
  Slider: {
    definition: { type: "Slider", role: "interactive", props: s.object({ label: s.string(), min: s.number(), max: s.number(), step: s.number().optional(), stateKey: s.string(), defaultValue: s.number().optional(), unit: s.string().optional() }), bindable: ["min", "max", "defaultValue"], a11y: { nameProp: "label" } },
    component: Slider as never,
  },
  TextField: {
    definition: { type: "TextField", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), kind: s.literal("text", "multiline", "number", "date", "time", "datetime-local").optional(), defaultValue: s.string().optional(), placeholder: s.string().optional() }), bindable: ["defaultValue"], a11y: { nameProp: "label" } },
    component: TextField as never,
  },
  Checkbox: {
    definition: { type: "Checkbox", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), defaultValue: s.boolean().optional() }), a11y: { nameProp: "label" } },
    component: Checkbox as never,
  },
  Button: {
    definition: { type: "Button", role: "interactive", props: s.object({ label: s.string(), onPress: actionRef(), variant: s.literal("primary", "secondary", "danger").optional() }), actionProps: ["onPress"], a11y: { nameProp: "label" } },
    component: Button as never,
  },
  Form: {
    definition: { type: "Form", role: "interactive", props: s.object({ title: s.string().optional(), submitLabel: s.string().optional(), onSubmit: actionRef() }), children: ["Select", "Slider", "Checkbox", "TextField", "Segmented", "Switch", "Stepper", "Choices", "Text", "Callout", "Stack", "Row"], actionProps: ["onSubmit"] },
    component: Form as never,
  },
};
