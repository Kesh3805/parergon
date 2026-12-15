import { createContext, useContext } from "react";

/** Whether the message being rendered is still arriving. */
export const StreamingContext = createContext(false);
export const useStreaming = (): boolean => useContext(StreamingContext);
