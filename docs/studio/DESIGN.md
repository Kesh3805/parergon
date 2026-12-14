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
┌ header: logo · scenario picker ▾ ·············· Search ⌃K · Inspect · ☀ ☾ ▭ ┐
├──────────── spec pane ─────────────┬┬──────────── preview card ──────────────┤
│ Source Nodes Events Data Issues …  ││ Preview ● Complete · 5 events · …  Fit… │
│ ─── sliding indicator              ││ ┌ stage ───────────────┐ ┌ drawer ────┐ │
│ (CodeMirror / tree / lists)        ││ │ rendered surface     │ │ Kpi #best  │ │
│                                    ││ └──────────────────────┘ │ bindings…  │ │
│ ● Valid JSON · Original   Ln, Col  ││ ⏮ ▶ ⏭ 5/5  ▂▂▂ ▂▂ ▂▂▂ ▂ ▏timeline       │
└────────────────────────────────────┴┴────────────────────────────────────────┘
```

- **Header.** Logo, a scenario picker popover (grouped, with arrow keys and Escape, focus returned on pick), the command palette (Ctrl/⌘K), an Inspect toggle (I) and theme icons.
- **Spec pane.** These tabs share one sliding indicator:
  - Source: CodeMirror JSON with lint, fault injection and a status line.
  - Nodes: the role tree, with the automatic composition manifest when present.
  - Events.
  - Data: a JSON tree with "read by" dependents and tool grounding.
  - Issues.
  - Actions log.
  - Export: React, JSONL or Vitest.
- **Preview card.** The live status ("● Complete / Streaming / Error") and trace stats, with "N refused" in red when anything was refused. Width presets (Fit, 375, 768, 1024) and a drag handle. The timeline (four labelled tracks, playhead, refusal marks) is the card's footer.
- **Inspector drawer.** It slides in over the preview's right side when a node is selected, and the stage pads itself so the preview reflows beside it instead of under it. It holds:
  - an ancestor breadcrumb;
  - binding provenance as a flow: data → each pipe step → result, plus "written by #k" (a jump);
  - local state, actions (registered or not), children, props and node diagnostics.
- **Split.** The pane split is resizable from 28–64 %. The handle is pointer-only and `aria-hidden`; both panes stay fully usable at the default split.
- **Compact (≤ 900 px).** The preview comes first and the spec pane follows. The picker takes the full width and the drawer becomes a bottom sheet. Width presets, the split handle and track labels are hidden. Below 420 px the brand name is visually hidden and only the logo shows. Coarse pointers get 44 px targets.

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
