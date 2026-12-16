/**
 * Renderer-neutral definitions of the components that compose() emits (PRD §7). Renderers
 * implement exactly these types and props. Every data value is a binding (requiresBinding),
 * so a composed surface can never carry copied literals (data grounding, threat model T4).
 */
import type { ComponentDefinition } from "../registry/registry.js";

export const COMPOSE_COMPONENT_TYPES = [
  "Stack",
  "Grid",
  "Section",
  "Kpi",
  "Table",
  "LineChart",
  "BarChart",
  "DonutChart",
  "KeyValue",
  "Checklist",
  "Timeline",
] as const;

export type ComposeComponentType = (typeof COMPOSE_COMPONENT_TYPES)[number];

export function composeRegistryDefinitions(): ComponentDefinition[] {
  return [
    { type: "Stack", role: "layout", children: "any", description: "Vertical flow. Props: gap?: 'sm'|'md'|'lg'." },
    { type: "Grid", role: "layout", children: "any", description: "Responsive grid. Props: columns?: number." },
    { type: "Section", role: "layout", children: "any", description: "Titled group. Props: title?: string.", a11y: { nameProp: "title" } },
    {
      type: "Kpi",
      role: "data",
      children: "none",
      description: "Single metric. Props: label: string, value: Binding, unit?: string, delta?: Binding, deltaLabel?: string, goodWhen?: 'up'|'down' (colours the change; leave it out when neither direction is clearly good).",
      bindable: ["value", "delta"],
      requiresBinding: ["value", "delta"],
      a11y: { nameProp: "label" },
    },
    {
      type: "Table",
      role: "data",
      children: "none",
      description: "Rows of records. Props: caption: string, rows: Binding, columns: {key,label,unit?,align?}[], rowKey?: string.",
      bindable: ["rows"],
      requiresBinding: ["rows"],
      a11y: { nameProp: "caption" },
    },
    {
      type: "LineChart",
      role: "data",
      children: "none",
      description: "Trend over an ordered x axis; renders its own table fallback. Props: title, data: Binding, x, y: string[], unit?, xKind?: 'time'|'category'.",
      bindable: ["data"],
      requiresBinding: ["data"],
      a11y: { nameProp: "title", requiresTextAlternative: true },
    },
    {
      type: "BarChart",
      role: "data",
      children: "none",
      description: "Comparison across categories; renders its own table fallback. Props: title, data: Binding, x, y: string[], unit?.",
      bindable: ["data"],
      requiresBinding: ["data"],
      a11y: { nameProp: "title", requiresTextAlternative: true },
    },
    {
      type: "DonutChart",
      role: "data",
      children: "none",
      description: "Parts of a whole (≤ 6 non-negative, same-unit parts); renders its own table fallback. Props: title, data: Binding, label, value, unit?.",
      bindable: ["data"],
      requiresBinding: ["data"],
      a11y: { nameProp: "title", requiresTextAlternative: true },
    },
    {
      type: "KeyValue",
      role: "data",
      children: "none",
      description: "One record. Props: title?: string, data: Binding, fields?: {key,label,unit?}[].",
      bindable: ["data"],
      requiresBinding: ["data"],
      a11y: { nameProp: "title" },
    },
    {
      type: "Checklist",
      role: "planning",
      children: "none",
      description: "Items with a done flag. Props: title?: string, items: Binding, labelKey: string, doneKey: string.",
      bindable: ["items"],
      requiresBinding: ["items"],
      a11y: { nameProp: "title" },
    },
    {
      type: "Timeline",
      role: "planning",
      children: "none",
      description: "Dated items. Props: title?: string, items: Binding, labelKey: string, dateKey: string.",
      bindable: ["items"],
      requiresBinding: ["items"],
      a11y: { nameProp: "title" },
    },
  ];
}
