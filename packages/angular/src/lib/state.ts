import { InjectionToken } from "@angular/core";
import type { Frame } from "@parergon/core";

/** Where a node sets a surface's local state: a pick in a table, a control's value. The message keeps it. */
export interface PrgLocalState {
  setState(surfaceId: string, key: string, value: unknown): void;
  /**
   * The surface as it is this moment. A page is redrawn a little after its state changes; what a press
   * does must count what was typed or pressed just before it, drawn yet or not.
   */
  frameNow?(surfaceId: string): Frame | undefined;
}

export const PRG_LOCAL_STATE = new InjectionToken<PrgLocalState>("PrgLocalState");
