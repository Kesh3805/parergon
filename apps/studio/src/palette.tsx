import { useEffect, useMemo, useRef, useState } from "react";

export interface Command {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  readonly hint?: string;
  readonly run: () => void;
}

/** Ctrl/⌘ K: scenarios and commands, keyboard first (combobox + listbox). */
export function Palette({ commands, onClose }: { commands: readonly Command[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  // Captured at first render, before focus moves into the palette (effects can run twice).
  const [back] = useState(() => document.activeElement as HTMLElement | null);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? commands.filter((c) => `${c.label} ${c.group}`.toLowerCase().includes(q)) : commands;
  }, [commands, query]);
  useEffect(() => {
    // Return focus where it was, unless the command moved it somewhere on purpose.
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    input.current?.focus();
    return () => {
      setTimeout(() => {
        const now = document.activeElement;
        if ((!now || now === document.body) && back?.isConnected) back.focus();
      }, 0);
    };
  }, [back]);
  useEffect(() => setActive(0), [query]);
  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    c.run();
  };
  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label="Command palette"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls="palette-list"
        aria-activedescendant={results[active] ? `cmd-${results[active]!.id}` : undefined}
        aria-autocomplete="list"
        placeholder="Jump to a scenario or run a command"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            run(results[active]);
          }
        }}
      />
      <ul id="palette-list" role="listbox" aria-label="Results">
        {results.length === 0 ? <li className="quiet pad">No match.</li> : null}
        {results.map((c, i) => (
          <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)} onClick={() => run(c)}>
            <span className="p-group">{c.group}</span>
            <span className="p-label">{c.label}</span>
            {c.hint ? <kbd>{c.hint}</kbd> : null}
          </li>
        ))}
      </ul>
    </dialog>
  );
}
