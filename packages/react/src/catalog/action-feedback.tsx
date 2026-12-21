/**
 * How an action answers: the confirmation, pending, done and failed states under a button. Used by
 * Button and Form (loaded on demand) and by the opt-in sets, so it is not part of the first load.
 */
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Icon } from "../icons.js";
import type { ActionState, ComponentRenderProps } from "../types.js";

type Controller = ReturnType<ComponentRenderProps["action"]>;
type Trigger = RefObject<HTMLButtonElement | null>;

export const busy = (s: ActionState) => s.status === "pending" || s.status === "confirming";

/** The question takes focus when it opens and gives it back to the control when it closes. */
function Confirm({ action: a, trigger }: { readonly action: Controller; readonly trigger: Trigger }) {
  const box = useRef<HTMLDivElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  // Layout effect: its cleanup runs while the question, and focus inside it, is still in the page.
  useLayoutEffect(() => {
    const node = box.current;
    const opener = trigger.current;
    yes.current?.focus();
    return () => {
      if (node?.contains(document.activeElement)) opener?.focus();
    };
  }, [trigger]);
  return (
    <div
      ref={box}
      className="prg-confirm"
      role="alertdialog"
      aria-label={a.confirmText}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        a.cancel();
      }}
    >
      <span>{a.confirmText}</span>
      <button ref={yes} type="button" className="prg-button" data-variant="primary" onClick={a.confirm}>
        Confirm
      </button>
      <button type="button" className="prg-button" onClick={a.cancel}>
        Cancel
      </button>
    </div>
  );
}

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
