/** Every component the package ships: the default catalogue, the extras, the business cards and those for agents. The docs read it too. */
import { defaultCatalog, type Catalog } from "@parergon/react";
import { agentCatalog, agentPacks } from "@parergon/react/agents";
import { extraCatalog } from "@parergon/react/extras";
import { businessCatalog, designCatalog, packs } from "@parergon/react/packs";
import { ROLES } from "./contract.js";

/** What a live answer may use: no agent is at work in its sample data, so it is not told of the cards for one. */
export const answering: Catalog = { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog };
export const everything: Catalog = { ...answering, ...agentCatalog };

const PACKS = Object.entries(packs);
const general = Object.keys(everything).filter((t) => !Object.hasOwn(businessCatalog, t) && !Object.hasOwn(agentCatalog, t));
/** The general components by what they do, then each card under the first business it was made for. */
export const GROUPS: readonly { readonly id: string; readonly label: string; readonly types: readonly string[] }[] = [
  ...ROLES.map((r) => ({ id: r.id, label: r.label, types: general.filter((t) => (everything[t]!.definition.role ?? "layout") === r.id) })),
  ...PACKS.map(([id, pack], i) => ({ id: `pack-${id}`, label: pack.label, types: pack.own.filter((t) => !PACKS.slice(0, i).some(([, earlier]) => earlier.own.includes(t))) })),
  ...Object.entries(agentPacks).map(([id, pack]) => ({ id: `agent-${id}`, label: pack.label, types: pack.own })),
].filter((g) => g.types.length > 0);
