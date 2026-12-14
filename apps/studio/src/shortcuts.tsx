import { useEffect, useRef, useState } from "react";

export const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const KEYS: readonly (readonly [string, string])[] = [
  [IS_MAC ? "⌘ K" : "Ctrl K", "Search scenarios and commands"],
  ["/", "Write a message"],
  ["Enter", "Send (Shift Enter adds a line)"],
  ["← →", "Step the answer in the devtools back or forward one event"],
  ["Home End", "First or last event (timeline focused)"],
  ["N P", "Next or previous refusal"],
  ["S", "Answer streaming speed: 0.25×, 1×, 4×, instant"],
  ["I", "Inspect mode: hover an answer, click a node"],
  ["T", "Text-only answers: what a client without the catalog shows"],
  ["Esc", "Leave inspect mode and close the inspector"],
  ["?", "This list"],
];

/** Keyboard shortcuts sheet (?). */
export function Shortcuts({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [back] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => {
      setTimeout(() => {
        const now = document.activeElement;
        if ((!now || now === document.body) && back?.isConnected) back.focus();
      }, 0);
    };
  }, [back]);
  return (
    <dialog
      ref={dialog}
      className="palette shortcuts"
      aria-labelledby="shortcuts-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className="shortcuts-head">
        <h2 id="shortcuts-title">Keyboard shortcuts</h2>
        <button type="button" className="icon ghost" aria-label="Close" onClick={onClose} autoFocus>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>
      <dl>
        {KEYS.map(([k, what]) => (
          <div key={k}>
            <dt>
              {k.split(" ").map((part) => (
                <kbd key={part}>{part}</kbd>
              ))}
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </dialog>
  );
}
