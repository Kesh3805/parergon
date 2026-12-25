import type { ComponentDefinition } from "@parergon/core";
import type { Drawing } from "./index.js";

/** `component` is absent for a type that every renderer draws itself, such as Table. */
export type Cards = { readonly [type: string]: { readonly definition: ComponentDefinition; readonly component?: Drawing; readonly fallbackText?: (props: never) => string } };
