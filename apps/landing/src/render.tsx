import { text } from "node:stream/consumers";
import { prerenderToNodeStream } from "react-dom/static";
import { Page } from "./Page";

/** Waits for the parts that load late, so they are in the page itself and need no script to appear. */
export const render = async () => text((await prerenderToNodeStream(<Page />, { progressiveChunkSize: Infinity })).prelude);
