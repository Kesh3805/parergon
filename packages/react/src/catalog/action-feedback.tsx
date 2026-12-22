/**
 * How an action answers: the confirmation, pending, done and failed states under a button. Used by
 * Button and Form (loaded on demand) and by the opt-in sets, so it is not part of the first load.
 */
import type { ComponentType, RefObject } from "react";
import { Icon } from "../icons.js";
import { later } from "./later.js";
import type { ActionState, ComponentRenderProps } from "../types.js";

export type Controller = ReturnType<ComponentRenderProps["action"]>;
export type Trigger = RefObject<HTMLButtonElement | null>;

export const busy = (s: ActionState) => s.status === "pending" || s.status === "confirming";

/** Asked only after a press, so it comes with the parts loaded once the page is up. */
const Confirm = later("Confirm") as unknown as ComponentType<{ readonly action: Controller; readonly trigger: Trigger }>;

/** What the host says happened, when its result carries a message. */
function messageOf(result: unknown): string | undefined {
  const message = typeof result === "object" && result !== null ? (result as { message?: unknown }).message : undefined;
  return typeof message === "string" && message ? message : undefined;
}

export function ActionFeedback({ action: a, trigger }: { readonly action: Controller; readonly trigger: Trigger }) {
  const { status, error, result } = a.state;
  return (
    <>
      {status === "confirming" ? <Confirm action={a} trigger={trigger} /> : null}
      <span className="prg-action-status" role="status" data-status={status}>
        {status === "success" ? <Icon name="success" /> : null}
        {status === "pending" ? "Working…" : status === "success" ? (messageOf(result) ?? "Done") : status === "error" ? (error ?? "Failed") : ""}
      </span>
    </>
  );
}
