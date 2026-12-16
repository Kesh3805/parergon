/** Every component the package ships: the default catalogue, the extras and the business cards. The docs read it too. */
import { defaultCatalog, type Catalog } from "@parergon/react";
import { extraCatalog } from "@parergon/react/extras";
import { businessCatalog, designCatalog, packs } from "@parergon/react/packs";
import { ROLES } from "./contract.js";

export const everything: Catalog = { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog };

const PACKS = Object.entries(packs);
const general = Object.keys(everything).filter((t) => !Object.hasOwn(businessCatalog, t));
/** The general components by what they do, then each card under the first business it was made for. */
export const GROUPS: readonly { readonly id: string; readonly label: string; readonly types: readonly string[] }[] = [
  ...ROLES.map((r) => ({ id: r.id, label: r.label, types: general.filter((t) => (everything[t]!.definition.role ?? "layout") === r.id) })),
  ...PACKS.map(([id, pack], i) => ({ id: `pack-${id}`, label: pack.label, types: pack.own.filter((t) => !PACKS.slice(0, i).some(([, earlier]) => earlier.own.includes(t))) })),
].filter((g) => g.types.length > 0);
