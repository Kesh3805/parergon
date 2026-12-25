/** Cards for what an assistant does besides answering. Styles in `extras.css`, `packs.css` and `agents.css`. */
import type { Catalog } from "@parergon/angular";
import { drawable } from "@parergon/angular/cards";
import * as shared from "@parergon/cards/agents";

export type { AgentPackName } from "@parergon/cards/agents";

export interface AgentPack extends Omit<shared.AgentPack, "catalog"> {
  /** The cards made for this work and the general ones any answer needs, ready to give to `provideParergon`. */
  readonly catalog: Catalog;
}
const pack = (p: shared.AgentPack): AgentPack => Object.freeze({ ...p, catalog: drawable(p.catalog) });

export const agentPacks: { readonly [K in shared.AgentPackName]: AgentPack } = Object.freeze({
  research: pack(shared.agentPacks.research),
  work: pack(shared.agentPacks.work),
  approvals: pack(shared.agentPacks.approvals),
  automations: pack(shared.agentPacks.automations),
  memory: pack(shared.agentPacks.memory),
  files: pack(shared.agentPacks.files),
});
/** Every card made for an agent, in one catalog. */
export const agentCatalog: Catalog = drawable(shared.agentCatalog);
