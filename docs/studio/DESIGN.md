# Parergon Studio: design

The Studio is the playground for Parergon (PRD P11). It is a developer tool for watching generative UI get built: every scenario is turned into a protocol event trace and replayed through the real engine store. So time travel, binding provenance and node diffs work the same way for every example, and nothing is simulated.

## Direction (v2)

**Calm instrument.** Two quiet panes, hairline structure, one accent, and motion that tells you what changed. The chrome steps back so the rendered surface and its provenance are what you see.

### History

- **v1** was a three-column inspector with hard grey borders. It was rejected in review as cluttered. Stylesheet: [archive/studio-v1.css](archive/studio-v1.css).
- **v2a, "Instrument":** IBM Plex, a green accent, solid 1px control borders, and five regions (scenarios, tree, preview, inspector, dock). It was built and then rejected as "sloppy": it had too many regions, hard chrome and no motion. Its stylesheet is kept at [archive/studio-v2a-instrument.css](archive/studio-v2a-instrument.css), as a failed experiment, per the Genesis brief. The archived stylesheets are not built or imported.
- **An external design proposal** ("Protocol Observatory", with Plex and a Newsreader serif on a bone palette) contributed the interaction list: time travel, X-ray, binding provenance, rejection lab, exports. Its cream and serif visual direction was not adopted.

### Reference studied

The reference was the A2UI playground (a2ui.open.bot), measured with computed styles in the browser and not copied:

| Aspect | Measured value |
| --- | --- |
| Type | Geist, with Geist Mono for metadata at 11 px |
| Hairlines | about 8–9 % ink |
| Buttons | 8 px radius, 13 px, weight 500 |
| Transitions | 150 ms `cubic-bezier(.4,0,.2,1)` |
| Panel and stream motion | 250–400 ms, smooth-out easing `cubic-bezier(.22,1,.36,1)`, a small translate plus a 1–2 px blur |
| Layout | an editor pane with a status line beside a preview card headed by a live status |

Parergon's own layout, tokens and components were written for this project.

## Layout

```
┌ header: logo · scenario picker ▾ ········· Search ⌃K · Inspect · ⌨ · ☀ ☾ ▭ ┐
├──────────── spec pane ─────────────┬┬──────────── preview card ──────────────┤
│ Source Nodes Events Data Issues …  ││ Preview ● Stream complete [1 refused]   │
│ ─── sliding indicator              ││          Rich|Text   Fit 375 768 1024   │
│ (CodeMirror / tree / lists)        ││ ┌ stage ──────────────────┌ drawer ───┐ │
│                                    ││ │ rendered surface        │ Kpi #best │ │
│                                    ││ │ [! Surface #bad refused]│ data→pipe │ │
│                                    ││ └─────────────────────────└───────────┘ │
│                                    ││ ‹ ▶ ›  Event 5 of 5  1 refusal  0.25× 1× │
│                                    ││ Text      ▆▆ text ▆▆                    │
│                                    ││ Surface          ▆ refused ▆  ┊         │
│                                    ││ Data                              ┊     │
│ ● Valid JSON · Original   Ln, Col  ││ Lifecycle ▆ start      ◆       ▆ end ┃  │
│                                    ││ #5 message.end  complete                │
└────────────────────────────────────┴┴────────────────────────────────────────┘
```

- **First view.** The Studio opens on "Regional dashboard" (surfaces, bindings, local state and a chart) at event 0, with "Press Space to replay N events" in the sheet and the Events tab showing the whole trace. A permalink (`#s=<scenario>&p=<event>&n=<surface>/<node>`) restores scenario, playhead and selection; theme, split, speed, tab and edits persist in `localStorage`.
- **Header.** Logo, a scenario picker popover (three sections: Rendering, Streaming and inputs, Safety, each item tagged with its group; arrow keys and Escape, focus returned on pick), the command palette (Ctrl K, ⌘K on macOS; focus returns where it was), an Inspect toggle (I), the keyboard shortcuts sheet (?) and theme icons.
- **Spec pane.** These tabs share one sliding indicator:
  - Source: CodeMirror JSON with lint, fault injection and a status line.
  - Nodes: the role tree, with the automatic composition manifest when present.
  - Events.
  - Data: a JSON tree with "read by" dependents and tool grounding.
  - Issues.
  - Actions log.
  - Export: React, JSONL or Vitest.
- **Preview card.** Stream state ("Not started / Streaming / Stream complete / Stream error", neutral dot) is separate from the outcome: "All accepted" in green, or "N surfaces refused" / "N warnings" as a button that opens Issues. A Rich / Text toggle (T) shows what a client without the catalog renders. Width presets (Fit, 375, 768, 1024) and a drag handle.
- **Refusals leave a trace.** A refused surface renders a red placeholder in the sheet ("Surface #bad refused · 3 reasons", with Why and the event link). Its nodes appear in the Nodes tree, faded and marked "not rendered", and are selectable. Issues nests each refused surface's causes under it, with a one-line fix per diagnostic code (`hints.ts`) and "Reveal in source" for nodes that never rendered.
- **Timeline.** The card's footer: step, play and step controls (single-step chevrons), "Event N of M", the refusal count (N and P jump between refusals), and a speed control (0.25×, 1×, 4×, instant; S cycles). Four 26 px tracks carry 12 px labels with colour keys and tooltips. Wide marks print their event type, refused marks print "refused", and host action calls appear as diamonds on Lifecycle. A caption under the strip names the current event and, when refused, why.
- **Inspector drawer.** It floats over the stage between the preview header and the timeline when a node is selected; the preview does not reflow. It holds:
  - an ancestor breadcrumb (every crumb a 24 px button);
  - binding provenance as a flow: data → each pipe step with its intermediate value (state operands resolved, e.g. `state.region ("North") → 3 rows`) → value → shown (as the component formats it), plus "written by #k" (a jump);
  - local state, actions (registered or not), children, props and node diagnostics;
  - for a refused surface or node: why it was refused, with fixes, the offering event, and the props as sent.
- **Split.** The pane split is resizable from 28–64 % by pointer or keyboard: it is a focusable `separator` (arrow keys in 2 % steps, Home and End, double-click resets).
- **Compact (≤ 900 px).** The preview comes first and the spec pane follows. The picker takes the full width. The drawer becomes a bottom sheet at 46 % of the viewport with a grip that expands it to 86 %, and the selected node scrolls into view above it. Touch tags a node on press in inspect mode. Width presets, the split handle and track labels are hidden. Tabs, icon buttons and theme buttons are 44 px; the tab strip fades at an edge that has more tabs. Below 420 px the brand name is visually hidden and only the logo shows.
- **Four spaces, one Studio.** PRD §12 describes four spaces: Examples, Playground, Catalog, Diagnostics. The Studio folds them into one workspace. Examples is the scenario picker. Playground is Source plus the preview and timeline. Diagnostics is the Issues tab plus the inspector. The Rich/Text toggle covers "compare text fallback and rich presentation". **Catalog is not built as a space yet:** nothing lists the registered components and their schemas. Branded themes are not built either. The consolidation is proposed as PC-10 in `docs/genesis/PRD_CHANGE_PROPOSALS.md`; the PRD is unchanged.

## Tokens

| Token | Light | Dark |
| --- | --- | --- |
| bg / panel / stage | #fafafa / #fff / #f4f4f5 | #09090b / #111113 / #0c0c0e |
| ink / muted | #0f0f11 / #5f5f68 | #ededf0 / #9a9aa4 |
| hairline / strong hairline | ink 8 % / 13 % | white 7 % / 12 % |
| accent (selection, playhead glow, focus) | #0a72ef, text #0059c7 | #3b94ff, text #6aafff |
| refused / warning / ok | #c4161c / #8f5b00 / #11692f | #ff7a73 / #f0b955 / #5fd38d |
| tracks text / surface / data | #2f5bd3 / #c2410c / #7c3aed | #4f86f0 / #e46f24 / #9a74ec |

- The track colors pass the dataviz palette validator, CVD separation included, against both surfaces.
- The primary button is ink, not accent.
- The radii are 6 px (small), 8 px (controls) and 12 px (cards).
- The type is Geist Variable at 13 px and Geist Mono Variable at 11–12 px for metadata, both self-hosted through `@fontsource-variable`.
- Elevation is a hairline ring plus one soft shadow. There are no solid borders on panels.

## Motion

| Token | Value | Used for |
| --- | --- | --- |
| `--ease` | `cubic-bezier(.22,1,.36,1)` | everything |
| `--quick` | 150 ms | hover, press (scale .98), colour |
| `--fast` | 250 ms | tab indicator, playhead, selection glide, popovers |
| `--slow` | 400 ms | drawer (translateX 14 px plus 2 px blur), frame width, node arrival |

- **Node arrival.** Streamed content fades up out of a 2 px blur (`.sheet .prg-node > *`).
- **Change flash.** Nodes changed by the last event flash a data-violet outline that fades in 900 ms.
- **Selection outline.** It glides only when the selection moves. Reflows and resizes snap, so it never lags behind content.
- **Dragging.** The playhead and the frame stop transitioning while dragged.
- **Reduced motion.** `prefers-reduced-motion` removes every animation and transition and hides the change flash.

## Accessibility

- **Landmarks.** The banner, the scenario details region, and main. The page h1 is the brand.
- **Picker.** A `menu` of `menuitemradio` items.
- **Spec tabs.** A `tablist` with arrow keys.
- **Node tree.** A `tree` with a roving tabindex.
- **Timeline.** A `slider` with keyboard and pointer control.
- **Palette.** A `<dialog>` with a combobox and listbox.
- **Scrollable code.** Code regions that scroll are focusable and labelled.
- **Global keys.** These are ignored while typing: Ctrl/⌘K, Space (play), ←/→ (step), I (inspect), Escape.
- **axe-core 4.14.1.** The last run found 0 violations across 100 runs; the exact coverage is in `docs/genesis/TRACEABILITY.md`.
- **Not done.** No one has tested the Studio with a screen reader, and there is no automated Playwright suite yet.
