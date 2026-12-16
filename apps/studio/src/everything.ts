/** Every component the package ships: the default catalogue and the extras. The docs read it too. */
import { defaultCatalog, type Catalog } from "@parergon/react";
import { extraCatalog } from "@parergon/react/extras";

export const everything: Catalog = { ...defaultCatalog, ...extraCatalog };
