/** Every component the package ships: the default catalogue, the extras and the business cards. The docs read it too. */
import { defaultCatalog, type Catalog } from "@parergon/react";
import { extraCatalog } from "@parergon/react/extras";
import { businessCatalog, designCatalog } from "@parergon/react/packs";

export const everything: Catalog = { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog };
