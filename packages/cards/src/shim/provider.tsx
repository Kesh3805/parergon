/** Stands in for the React package's provider: the cards ask it only which links and pictures are allowed. */
import type { Policy } from "@parergon/core";
import { createContext, useContext } from "react";

export const PolicyContext = createContext<Policy>({ actions: [] });
export const useParergon = (): { readonly policy: Policy } => ({ policy: useContext(PolicyContext) });
