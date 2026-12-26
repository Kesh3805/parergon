import type { Surface } from "@parergon/react";
import type { UIMessage } from "ai";
import type { Shop } from "./data.ts";

/** The AI SDK's message, with the two parts this app adds to it. */
export type ShopMessage = UIMessage<never, { shop: Shop; plan: Surface }>;
