import type { Surface } from "../protocol/types.js";
import type { Frame, FrameContext } from "./frame.js";

/** What a frame was made from. */
export interface FrameInputs {
  readonly surface: Surface;
  readonly data: unknown;
  readonly annotations: unknown;
  readonly context: FrameContext;
}

/** Kept beside frames, not on them: revision counters repeat across snapshots, identities do not. */
export const inputs = new WeakMap<Frame, FrameInputs>();
