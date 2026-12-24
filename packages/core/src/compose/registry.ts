/**
 * Renderer-neutral definitions of the components that compose() emits (PRD §7). Renderers
 * implement exactly these types and props. Every data value is a binding (requiresBinding),
 * so a composed surface can never carry copied literals (data grounding, threat model T4).
 */
import type { ComponentDefinition } from "../registry/registry.js";

const data = (type: string, bound: readonly string[], nameProp: string, more?: Partial<ComponentDefinition>): ComponentDefinition => ({ type, role: "data", children: "none", bindable: bound, requiresBinding: bound, a11y: { nameProp }, ...more });
const chart = (type: string) => data(type, ["data"], "title", { a11y: { nameProp: "title", requiresTextAlternative: true } });
const DEFINITIONS: readonly ComponentDefinition[] = [
  { type: "Stack", role: "layout", children: "any" },
  { type: "Grid", role: "layout", children: "any" },
  { type: "Card", role: "layout", children: "any" },
  { type: "Section", role: "layout", children: "any", a11y: { nameProp: "title" } },
  data("Kpi", ["value", "delta"], "label"),
  data("Table", ["rows"], "caption"),
  chart("LineChart"),
  chart("BarChart"),
  chart("DonutChart"),
  data("KeyValue", ["data"], "title"),
  data("Checklist", ["items"], "title", { role: "planning" }),
  data("Timeline", ["items"], "title", { role: "planning" }),
];

export type ComposeComponentType = "Stack" | "Grid" | "Card" | "Section" | "Kpi" | "Table" | "LineChart" | "BarChart" | "DonutChart" | "KeyValue" | "Checklist" | "Timeline";
export const COMPOSE_COMPONENT_TYPES = DEFINITIONS.map((d) => d.type) as readonly ComposeComponentType[];
export const composeRegistryDefinitions = (): ComponentDefinition[] => [...DEFINITIONS];
