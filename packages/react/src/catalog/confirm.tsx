import { useLayoutEffect, useRef } from "react";
import type { Controller, Trigger } from "./action-feedback.js";

/**
 * The question before an action. Its words are the app's. Words fixed in advance cannot vouch for what
 * the answer put in the payload, so then what will be sent is written out under them.
 *
 * It takes focus when it opens and gives it back to the control when it closes: it takes it
 * itself, not its Confirm button: Enter pressed twice, or held, would answer a question nobody read.
 */
export default function Confirm({ action: a, trigger }: { readonly action: Controller; readonly trigger: Trigger }) {
  const sends = Object.entries(a.sends ?? {}).flatMap(([k, v]) => (v === undefined ? [] : [`${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`])).join(", ");
  const box = useRef<HTMLDivElement>(null);
  // Layout effect: its cleanup runs while the question, and focus inside it, is still in the page.
  useLayoutEffect(() => {
    const node = box.current;
    const opener = trigger.current;
    node?.focus();
    return () => {
      if (node?.contains(document.activeElement)) opener?.focus();
    };
  }, [trigger]);
  return (
    <div
      ref={box}
      tabIndex={-1}
      className="prg-confirm"
      role="alertdialog"
      aria-label={a.confirmText}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        a.cancel();
      }}
    >
      <span>
        {a.confirmText}
        {sends ? <small>Sends {sends}</small> : null}
      </span>
      <button type="button" className="prg-button" data-variant="primary" onClick={a.confirm}>
        Confirm
      </button>
      <button type="button" className="prg-button" onClick={a.cancel}>
        Cancel
      </button>
    </div>
  );
}
