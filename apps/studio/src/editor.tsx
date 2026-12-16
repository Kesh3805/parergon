import { json, jsonParseLinter } from "@codemirror/lang-json";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter } from "@codemirror/lint";
import { EditorSelection } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface EditorHandle {
  /** Select the first occurrence of `text` and scroll it into view. Returns false if absent. */
  reveal(text: string): boolean;
  focus(): void;
}

export interface CursorInfo {
  readonly line: number;
  readonly col: number;
}

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "12px", backgroundColor: "var(--canvas)", color: "var(--ink)" },
  ".cm-scroller": { fontFamily: "var(--mono)", lineHeight: "1.6" },
  ".cm-gutters": { backgroundColor: "var(--canvas)", color: "var(--muted)", border: "none" },
  ".cm-activeLine": { backgroundColor: "var(--hover)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--hover)", color: "var(--ink)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "var(--accent-wash) !important" },
  ".cm-cursor": { borderLeftColor: "var(--ink)" },
  "&.cm-focused": { outline: "2px solid var(--accent)", outlineOffset: "-2px" },
  "& .cm-matchingBracket": { backgroundColor: "transparent" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: "var(--accent-wash)", borderRadius: "4px" },
  ".cm-foldPlaceholder": { backgroundColor: "var(--hover)", border: "1px solid var(--line)", color: "var(--muted)" },
  ".cm-tooltip": { backgroundColor: "var(--panel)", border: "1px solid var(--line)", color: "var(--ink)" },
  ".cm-diagnostic": { padding: "4px 8px" },
  ".cm-diagnostic-error": { borderLeft: "none", color: "var(--refused)" },
  ".cm-panels": { backgroundColor: "var(--panel)", color: "var(--ink)" },
  ".cm-searchMatch": { backgroundColor: "var(--warning-wash)" },
});

const highlight = HighlightStyle.define([
  { tag: t.propertyName, color: "var(--code-key)" },
  { tag: t.string, color: "var(--code-string)" },
  { tag: t.number, color: "var(--code-number)" },
  { tag: [t.bool, t.null], color: "var(--code-keyword)" },
  { tag: [t.brace, t.squareBracket, t.separator, t.punctuation], color: "var(--muted)" },
]);

export const JsonEditor = forwardRef<EditorHandle, { value: string; onChange: (value: string) => void; onCursor?: (c: CursorInfo) => void; label: string }>(function JsonEditor(
  { value, onChange, onCursor, label },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | undefined>(undefined);
  const callbacks = useRef({ onChange, onCursor });
  // True while the document is replaced from outside, so that replacement is not reported as an edit.
  const external = useRef(false);
  useEffect(() => {
    callbacks.current = { onChange, onCursor };
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const v = new EditorView({
      parent: el,
      doc: value,
      extensions: [
        basicSetup,
        json(),
        EditorView.lineWrapping,
        // axe does not count contenteditable as focusable; say so explicitly.
        EditorView.contentAttributes.of({ tabindex: "0" }),
        linter(jsonParseLinter(), { delay: 250 }),
        lintGutter(),
        theme,
        syntaxHighlighting(highlight),
        EditorView.contentAttributes.of({ "aria-label": label }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !external.current) callbacks.current.onChange(u.state.doc.toString());
          if (u.selectionSet || u.docChanged) {
            const head = u.state.selection.main.head;
            const line = u.state.doc.lineAt(head);
            callbacks.current.onCursor?.({ line: line.number, col: head - line.from + 1 });
          }
        }),
      ],
    });
    view.current = v;
    return () => {
      v.destroy();
      view.current = undefined;
    };
    // The editor is created once; `value` changes are pushed in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // External changes (scenario switch, fault injection, discard) replace the document.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const current = v.state.doc.toString();
    if (current === value) return;
    external.current = true;
    try {
      v.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    } finally {
      external.current = false;
    }
  }, [value]);

  useImperativeHandle(ref, () => ({
    reveal(text: string) {
      const v = view.current;
      if (!v) return false;
      const at = v.state.doc.toString().indexOf(text);
      if (at < 0) return false;
      const range = EditorSelection.range(at, at + text.length);
      v.dispatch({ selection: EditorSelection.create([range]), effects: EditorView.scrollIntoView(range, { y: "center" }) });
      v.focus();
      return true;
    },
    focus() {
      view.current?.focus();
    },
  }));

  return <div className="editor-host" ref={host} />;
});
