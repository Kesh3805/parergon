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
┌ header: logo ··················· + New chat · Search ⌃K · Inspect · ⌨ · ☀ ☾ ▭ ┐
├──────────────── chat ──────────────────┬┬──────────── devtools ──────────────┤
│ Chat                        Rich|Text  ││ Devtools  Show revenue by region   │
│                 ┌──────────────────────┐││ Source Nodes Events Data Issues …  │
│                 │ Show revenue by region│││ ‹ › Event 8 of 8   0.25× 1× 4× Inst │
│                 └──────────────────────┘││ Text      ▆ text ▆ text ▆           │
│ (P) Revenue by region (sample data)…   ││ Surface              ▆ snapshot     │
│     [Region ▾] [KPI] [KPI] [chart]     ││ Lifecycle ▆ start             ▆ end │
│     [! Surface #bad refused · Why]     ││ #8 message.end complete             │
│     8 events          In devtools Replay││ #1 message.start …    │ event JSON  │
│ [suggested question] [suggested …]     ││                ┌ drawer: Kpi #sum ┐ │
│ ┌ Ask about revenue, deploys… ──── ↑ ┐ ││                │ data → pipe → …  │ │
│ Offline: recorded scenarios, no model  ││                └──────────────────┘ │
└────────────────────────────────────────┴┴────────────────────────────────────┘
```

- **A chat, not a player.** The left pane is a conversation. Each question gets an answer that streams into its own engine store event by event, through the same reducer path a live transport uses: forward steps dispatch only the new events, and the Parergon renderer draws the text, surfaces and refusals as they land. A short beat precedes the first event, then text arrives a few words at a time and structure lands with a pause, so an answer reads like a model streaming. There is no play or pause button. The conversation follows the conventions of ChatGPT's web chat, which readers already know: questions sit in rounded bubbles on the right; answers have no avatar or card and read at 15 px / 1.7 in the column; a single breathing dot shows before the first token and then rides at the end of the latest paragraph while text streams; quiet icon actions sit under each answer (Copy, Stream again, Show in devtools), shown on hover except under the latest answer; the composer is a pill with a round send button; and a round "scroll to the latest message" button appears when the reader has scrolled up. Reduced motion stops the dot's breathing.
- **Offline, and it says so.** No model is called. Each scenario carries the question that leads to it and a few keywords (`examples.ts`). A typed question goes to the recorded answer whose keywords it mentions most. A question that matches nothing gets an honest reply that the Studio runs offline, with questions to try. The composer's footnote says the same.
- **First view.** The Studio asks "Show revenue by region" on load, and the answer streams in. Suggested questions sit above the composer; an empty chat (New chat) shows them as cards. A permalink (`#s=<scenario>&p=<event>&n=<surface>/<node>`) restores the answer, event and selection without streaming. Theme, split, tab and speed persist in `localStorage`.
- **Smooth by measurement.** Streaming costs were measured with long-task and long-animation-frame observers. Three fixes came out of that: the devtools follow a streaming answer at most four times a second at transition priority, so the chat gets every frame; answers above the one streaming are memoised and skip re-rendering; and nothing calls `Element.scrollIntoView`, which scrolled the chat as well as its own list and forced a full layout on every event (it is replaced by `scroll.ts`, which scrolls only the list that owns the row). Answers scrolled out of view use `content-visibility: auto`. Text is cut into chunks of about six characters, about 22 ms apart at 1×.
- **Spaces.** The header switches between Chat and Catalog. The chat keeps streaming while the Catalog is open.
- **Catalog.** Every registered component in the default catalog, grouped by role (Text, Layout, Data, Input, Media, Planning) with a filter and arrow-key navigation. A component's page shows:
  - a live example written as a surface spec (`catalog-fixtures.ts`) and rendered through the engine, so validation, bindings and URL policy all apply, with its validity and any diagnostics; host actions are logged under it;
  - its props, read from the schema (`describeSchema` in `@parergon/react`): name, type, required, and whether it is literal, may be bound or must be bound; a schema from another library says so instead of guessing;
  - its contract as the engine enforces it: children, bindable and must-bind props, URL props, bound URLs, action props, accessible name and text alternative;
  - the spec a model sends for the example, with Copy.
  The Image example shows its alt text because the Studio allows no image origins; the page says so. A permalink (`#c=<Component>`) opens a component.
- **Header.** Logo, the Chat and Catalog switch, New chat, the command palette (Ctrl K, ⌘K on macOS; it lists every question as "Ask", and focus returns where it was), Inspect (I), the keyboard shortcuts sheet (?) and theme icons.
- **Devtools pane.** It describes one answer, named in its header: the newest, or the one whose Inspect you pressed or whose node you clicked. These tabs share one sliding indicator:
  - Source: CodeMirror JSON for that answer's scenario, with lint, fault injection and a status line. A valid edit re-renders the answer in the chat.
  - Nodes: the role tree, with the automatic composition manifest when present.
  - Events: the timeline and the event list.
  - Data: a JSON tree with "read by" dependents and tool grounding.
  - Issues.
  - Actions log: calls made from that answer.
  - Export: React, JSONL or Vitest.
- **Timeline (Events tab).** Step chevrons, "Event N of M", the refusal count (N and P jump between refusals), "Streaming" while the answer streams or "Jump to end" after scrubbing, and the answer streaming speed (0.25×, 1×, 4×, instant; S cycles; PRD §12 "configurable speed"). Four 26 px tracks carry 12 px labels with colour keys and tooltips. Wide marks print their event type, refused marks print "refused", and host action calls appear as diamonds on Lifecycle. A caption names the current event. Dragging, or ← and →, moves that answer back in time; the chat shows "Viewing event N of M" under it.
- **Refusals leave a trace.** A refused surface renders a red placeholder inside the answer ("Surface #bad refused · 3 reasons", with Why), and the answer's footer shows "1 surface refused", which opens Issues. Its nodes appear in the Nodes tree, faded and marked "not rendered", and are selectable. Issues nests each refused surface's causes under it, with a one-line fix per diagnostic code (`hints.ts`) and "Reveal in source" for nodes that never rendered.
- **Inspect.** With Inspect on, hovering an answer shows an X-ray box and tag; clicking a node selects it, moves the devtools to that answer and opens the inspector drawer over the devtools. The drawer holds:
  - an ancestor breadcrumb (every crumb a 24 px button);
  - binding provenance as a flow: data → each pipe step with its intermediate value (state operands resolved, e.g. `state.region ("North") → 3 rows`) → value → shown (as the component formats it), plus "written by #k" (a jump);
  - local state, actions (registered or not), children, props and node diagnostics;
  - for a refused surface or node: why it was refused, with fixes, the offering event, and the props as sent.
- **Message ids.** Each answer is streamed under its own message id (`t1`, `t2`, …) so two answers to the same question never share DOM ids; Source shows the scenario as written, while Events and Export show the events as streamed.
- **Split.** The chat/devtools split is resizable from 36–70 % by pointer or keyboard: it is a focusable `separator` (arrow keys in 2 % steps, Home and End, double-click resets).
- **Compact (≤ 900 px).** The chat fills the screen first and the devtools follow below. The avatar column folds away. The drawer becomes a bottom sheet at 46 % of the viewport with a grip that expands it to 86 %, and the selected node scrolls into view above it. Touch tags a node on press in inspect mode. The split handle and track labels are hidden. Tabs, icon buttons, theme buttons and Send are 44 px; the tab strip fades at an edge that has more tabs. Below 420 px the brand name is visually hidden and only the logo shows.
- **Four spaces, one Studio.** PRD §12 describes four spaces: Examples, Playground, Catalog, Diagnostics. The Studio folds them into one workspace. Examples is the chat's suggested questions and the palette's Ask list. Playground is the chat plus Source and the timeline. Diagnostics is the Issues tab plus the inspector. The Rich/Text toggle covers "compare text fallback and rich presentation". Catalog is the Catalog space. Branded themes are not built yet. The consolidation is proposed as PC-10 in `docs/genesis/PRD_CHANGE_PROPOSALS.md`; the PRD is unchanged.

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

### Brands

The Brand picker (chat header, each catalog example, and the palette as "Brand: …") re-skins only the answers and examples, never the Studio chrome: brands belong to the product embedding Parergon, and the Studio's own identity stays fixed so the difference is easy to see. Presets are Harbor (deep teal, serif display, 14px radius), Ember (rust, 8px) and Graphite (monochrome, mono display, 2px). Graphite keeps the default chart series: a monochrome brand still needs hue to tell series apart.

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
