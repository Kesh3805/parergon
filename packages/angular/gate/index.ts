/**
 * Gated actions: a person sees exactly what an action would change, and only that is approved. The look is in
 * `@parergon/angular/gate.css`, after `extras.css`, `packs.css` and `agents.css`.
 */
export { browserGate, provideGates, PrgGates, type GatedActionHost, type GatedActions, type GateSettings, type GatesConfig, type GateStorage } from "./gates.js";
export { gateCatalog, PrgGateCard, PrgGatedAction } from "./gate.component.js";
export * from "@parergon/core/gate";
