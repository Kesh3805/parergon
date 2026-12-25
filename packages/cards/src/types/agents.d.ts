import type { Cards } from "./card.js";

export interface AgentPack {
  readonly label: string;
  readonly about: string;
  /** The cards made for this work. */
  readonly own: readonly string[];
  /** Those and the general ones any answer needs. */
  readonly catalog: Cards;
}
export type AgentPackName = "research" | "work" | "approvals" | "automations" | "memory" | "files";
export declare const agentPacks: { readonly [K in AgentPackName]: AgentPack };
export declare const agentCatalog: Cards;
