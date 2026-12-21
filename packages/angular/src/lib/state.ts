import { InjectionToken } from "@angular/core";

/** Where a node sets a surface's local state: a pick in a table, a control's value. The message keeps it. */
export interface PrgLocalState {
  setState(surfaceId: string, key: string, value: unknown): void;
}

export const PRG_LOCAL_STATE = new InjectionToken<PrgLocalState>("PrgLocalState");
