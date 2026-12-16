"use client";
import type { Catalog } from "../types.js";
import { dataEntries } from "./data.js";
import { dynamicEntries } from "./dynamic.js";
import { interactiveEntries } from "./interactive.js";
import { layoutEntries } from "./layout.js";
import { mediaEntries } from "./media.js";
import { textEntries } from "./text.js";

/** The built-in P0 catalogue (PRD §7): 38 components. Spread and extend to add your own. */
export const defaultCatalog: Catalog = Object.freeze({ ...textEntries, ...layoutEntries, ...dataEntries, ...interactiveEntries, ...dynamicEntries, ...mediaEntries });

export { formatCell, formatNumber } from "./format.js";
export { describeSchema, s, type Schema, type SchemaInfo } from "./schema.js";
export { DataTable } from "./data.js";
