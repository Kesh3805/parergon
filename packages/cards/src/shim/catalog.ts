/** Stands in for the React package's built-in catalog. A renderer draws those itself, so only what they are is here. */
import { standardDefinitions } from "@parergon/core/catalog";

export const defaultCatalog = Object.freeze(Object.fromEntries(Object.values(standardDefinitions).map((definition) => [definition.type, Object.freeze({ definition })])));
