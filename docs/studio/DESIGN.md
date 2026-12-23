# Parergon Studio: design

The Studio is the playground for Parergon (PRD P11). It is a developer tool for watching generative UI get built: every scenario is turned into a protocol event trace and replayed through the real engine store. So time travel, binding provenance and node diffs work the same way for every example, and nothing is simulated.

## Direction (v5): plain frame, quiet wall

The Studio shares the showcase's wall, type and oxblood. It has three habits of its own.

- **The mark is a ribbon folded once into a P** (`docs/assets/logo.svg`, 23 Dec 2026). It is drawn plain in oxblood beside the name, and in white on an oxblood rounded tile where it stands alone. Two earlier marks were rejected by the product owner: a frame with chart blocks in it, and an empty frame with its opening off centre.
- **It opens on an explanation.** The first tab shows where one figure came from: the app's rows, the ones left out, each step, and what is drawn. It is worked out by the engine from the answer on screen, so what the reader picks in the answer changes it too.
- **One frame, and it means something.** A thin (3 px) oxblood frame marks the answer the devtools are reading; the others lie on the wall without one. Round a catalog example the frame turns grey while the JSON is broken and orange when the engine refuses it. The state is also said in words.
- **Lists are lists.** The catalog, its text and the questions on the start screen lie straight on the wall. A name and what belongs to it are joined by dotted leaders where they used to sit in boxes. Only what can be edited or inspected is a sheet.
- **Big, tight headings** carry the pages. Everything else stays small and calm.

### History

- **v1** was a three-column inspector with hard grey borders. It was rejected in review as cluttered. Stylesheet: [archive/studio-v1.css](archive/studio-v1.css).
- **v2a, "Instrument":** IBM Plex, a green accent, solid 1px control borders, and five regions (scenarios, tree, preview, inspector, dock). It was built and then rejected as "sloppy": it had too many regions, hard chrome and no motion. Its stylesheet is kept at [archive/studio-v2a-instrument.css](archive/studio-v2a-instrument.css), as a failed experiment, per the Genesis brief. The archived stylesheets are not built or imported.
- **v2b, "Calm instrument":** two hairline cards, Geist, 8–12 px radii, ink buttons and a blue accent, after the A2UI playground. It worked, and was rejected in review on 15 Dec 2026 as looking like every other developer tool. Its stylesheet is kept at [archive/studio-v2-calm.css](archive/studio-v2-calm.css). The layout and behaviour it settled are still in use.
- **v3, "The back room of the gallery":** the showcase's wall, with a plain oxblood frame on the active answer and grey frames on the others. It was replaced on 17 Dec 2026: the request was for something different, and a plain frame said only which answer was active. Its stylesheet is kept at [archive/studio-v3-gallery.css](archive/studio-v3-gallery.css).
- **v4, "The frame is the stream":** the frame was the answer's own events written out as characters on a canvas, loose until the engine accepted them and solid after. The timeline drew its marks the same way. It was built, put on the landing page too, and rejected by the product owner on 17 Dec 2026: the characters read as noise round the work. The component is kept, not built, at [archive/ring-v4.tsx.txt](archive/ring-v4.tsx.txt). What was liked stayed: the leaders, the headings and the wall.
- **An external design proposal** ("Protocol Observatory", with Plex and a Newsreader serif on a bone palette) contributed the interaction list: time travel, X-ray, binding provenance, rejection lab, exports. Its cream and serif visual direction was not adopted.

### Reference studied (for v2; its motion timings remain)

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
┌ header: logo ································ + New chat · Search ⌃K · ☾ ┐
├──────────────── chat ──────────────────┬┬──────────── devtools ──────────────┤
│ Click a figure…  Inspect Brand Rich|Text ││ Explain Data Events JSON Code Issues │
│                                        ││ Quarter revenue   Kpi #sum           │
│  Show revenue by region                ││ o your data at /monthly      6 rows  │
│  Revenue by region (sample data)…      ││ |   the rows, the unused crossed off │
│     [Region v]                         ││ o keep rows where region is North    │
│     [KPI, outlined] [KPI] [chart]      ││ o add up revenue                     │
│     [! Surface #bad refused · Why]     ││ * drawn as Kpi             $558,750  │
│ [suggested question] [suggested …]     ││ -----------------------------------  │
│ ( Ask a question …                 ^ ) ││ Every part of this answer, with what │
│ Offline: recorded scenarios, no model  ││ each one shows now                   │
└────────────────────────────────────────┴┴──────────────────────────────────────┘
```

- **A chat, not a player.** The left pane is a conversation. Each question gets an answer that streams into its own engine store event by event, through the same reducer path a live transport uses: forward steps dispatch only the new events, and the Parergon renderer draws the text, surfaces and refusals as they land. A short beat precedes the first event, then text arrives a few words at a time and structure lands with a pause, so an answer reads like a model streaming. There is no play or pause button. Each question is the title of its framed answer, which reads at 15.5 px / 1.6. From ChatGPT's web chat, which readers already know, come the rest: a single breathing dot shows before the first token and then rides at the end of the latest paragraph while text streams; quiet icon actions sit under each answer (Copy, Stream again, Show in devtools), shown on hover except under the latest answer; and a "scroll to the latest message" button appears at the edge of the frame when the end is out of view. Reduced motion stops the dot's breathing.
- **Live where there is a model, offline where there is not, and it says which.** On the site, a question without a recorded answer goes to Gemini (`live.ts`, `apps/worker`). Elsewhere no model is called. Each scenario carries the question that leads to it and a few keywords (`examples.ts`). A typed question goes to the recorded answer whose keywords it mentions most. A question that matches nothing gets an honest reply that the Studio runs offline, with questions to try. The composer's footnote says the same.
- **First view.** The Studio asks "Show revenue by region" on load, and the answer streams in. Suggested questions sit above the composer; an empty chat (New chat) lists them. A permalink (`#s=<scenario>&p=<event>&n=<surface>/<node>`) restores the answer, event and selection without streaming. Theme, split, tab and speed persist in `localStorage`.
- **Smooth by measurement.** Streaming costs were measured with long-task and long-animation-frame observers. Three fixes came out of that: the devtools follow a streaming answer at most four times a second at transition priority, so the chat gets every frame; answers above the one streaming are memoised and skip re-rendering; and nothing calls `Element.scrollIntoView`, which scrolled the chat as well as its own list and forced a full layout on every event (it is replaced by `scroll.ts`, which scrolls only the list that owns the row). Answers scrolled out of view use `content-visibility: auto`. Text is cut into chunks of about six characters, about 22 ms apart at 1×.
- **Spaces.** The header switches between Chat and Catalog. The chat keeps streaming while the Catalog is open.
- **Catalog.** Every registered component in the default catalog, grouped by role (Text, Layout, Data, Input, Media, Planning) with a filter and arrow-key navigation. A component's page shows:
  - a live example written as a surface spec (`catalog-fixtures.ts`) and rendered through the engine, so validation, bindings and URL policy all apply, with its validity and any diagnostics; host actions are logged under it;
  - its props, read from the schema (`describeSchema` in `@parergon/react`): name, type, required, and whether it is literal, may be bound or must be bound; a schema from another library says so instead of guessing;
  - its contract as the engine enforces it: children, bindable and must-bind props, URL props, bound URLs, action props, accessible name and text alternative;
  - the spec a model sends for the example, with Copy. From 1240 px it stays beside the example it changes.
  The list names what each component will take only from your data.
  The Image example shows its alt text because the Studio allows no image origins; the page says so. A permalink (`#c=<Component>`) opens a component.
- **Header.** Logo, the Chat and Catalog switch, New chat, the command palette (Ctrl K, ⌘K on macOS; it lists every question as "Ask", and focus returns where it was), and one theme button. Trials is named here only while it is open; it is reached from Search or by link, as is the keyboard shortcuts sheet (?).
- **Devtools pane.** It describes one answer, named in its header: the newest, or the one whose Inspect you pressed or whose node you clicked. The header is left out while there is only one answer. These tabs share one sliding indicator, in the order of the story:
  - JSON: CodeMirror JSON for that answer's scenario, with lint, fault injection and a status line. A valid edit re-renders the answer in the chat.
  - Explain (first): one part explained, over the list of every part with the value it shows now. It opens on the figure that was worked out from rows. Pointing at a row outlines the part in the answer. A composed answer also says why it looks as it does.
  - Events: the timeline and the event list.
  - Data: opens on what the explained part reads; a JSON tree with "read by" dependents and tool grounding.
  - Issues.
  - Actions log: calls made from that answer. It is there only when the answer can make one.
  - Code: the least React that draws the answer, the same with its events replayed, the events as JSONL, or a Vitest test.
- **Timeline (Events tab).** Step chevrons, "Event N of M", the refusal count (N and P jump between refusals), "Streaming" while the answer streams or "Jump to end" after scrubbing, and the answer streaming speed (0.25×, 1×, 4×, instant; S cycles; PRD §12 "configurable speed"). Four 26 px tracks carry 12 px labels with colour keys and tooltips. Wide marks print their event type, refused marks print "refused", and host action calls appear as diamonds on Lifecycle. A caption names the current event. Dragging, or ← and →, moves that answer back in time; the chat shows "Viewing event N of M" under it.
- **Refusals leave a trace.** A refused surface renders an orange placeholder inside the answer ("Surface #bad refused · 3 reasons", with Why), and the answer's footer shows "1 surface refused", which opens Issues. Its nodes appear in the list of parts, faded and marked "not rendered", and are selectable. Issues nests each refused surface's causes under it, with a one-line fix per diagnostic code (`hints.ts`) and "Reveal in source" for nodes that never rendered.
- **Inspect.** On a wide screen a click on a figure, chart or table explains it; controls keep their own clicks. With Inspect on, controls can be picked too: hovering an answer shows an X-ray box and tag; clicking a node selects it, moves the devtools to that answer and explains it in the first tab, or in a bottom sheet on a phone. It holds:
  - an ancestor breadcrumb (every crumb a 24 px button);
  - binding provenance as a flow: data → each pipe step with its intermediate value (state operands resolved, e.g. `state.region ("North") → 3 rows`) → value → shown (as the component formats it), plus "written by #k" (a jump);
  - local state, actions (registered or not), children, props and node diagnostics;
  - for a refused surface or node: why it was refused, with fixes, the offering event, and the props as sent.
- **Message ids.** Each answer is streamed under its own message id (`t1`, `t2`, …) so two answers to the same question never share DOM ids; Source shows the scenario as written, while Events and Export show the events as streamed.
- **Split.** The chat/devtools split is resizable from 36–70 % by pointer or keyboard: it is a focusable `separator` (arrow keys in 2 % steps, Home and End, double-click resets).
- **Compact (≤ 980 px).** The chat and the devtools take turns filling the screen, switched in the header. At 660 px and below the theme button leaves the header; it is in Search. The drawer becomes a bottom sheet at 46 % of the viewport with a grip that expands it to 86 %, and the selected node scrolls into view above it. Touch tags a node on press in inspect mode. The split handle is hidden and the track labels become a row above the timeline. Tabs, icon buttons, theme buttons and Send are 44 px to the touch, though switches are painted 36 px tall so they stay pills; the catalog list is put away behind Browse; the tab strip fades at an edge that has more tabs. Below 420 px the brand name is visually hidden and only the logo shows.
- **Four spaces, one Studio.** PRD §12 describes four spaces: Examples, Playground, Catalog, Diagnostics. The Studio folds them into one workspace. Examples is the chat's suggested questions and the palette's Ask list. Playground is the chat plus Source and the timeline. Diagnostics is the Issues tab plus the inspector. The Rich/Text toggle covers "compare text fallback and rich presentation". Catalog is the Catalog space. The consolidation is proposed as PC-10 in `docs/genesis/PRD_CHANGE_PROPOSALS.md`; the PRD is unchanged.

## Tokens

| Token | Light | Dark |
| --- | --- | --- |
| wall / paper / inset and frame mat | #dfe3e4 / #fff / #f1f3f3 | #101314 / #1c2022 / #15191a |
| ink / muted | #15181a / #4f585c | #edf0f1 / #a6b0b4 |
| hairline / strong hairline | ink 11 % / 18 % | white 10 % / 16 % |
| frame | #7c1023 | #7c1226 |
| accent (selection, focus, send) | #7c1023 | #b8324c, text #f09aa8 |
| refused / warning / ok | #873400 / #8f5b00 / #11692f | #ff9057 / #f0b955 / #5fd38d |
| tracks text / surface / data | #2f66a8 / #8f6400 / #7a52a0 | #5f95d6 / #b8892e / #9a78c8 |

- Refusals are orange, not red: next to an oxblood frame a red would read as decoration.
- The tracks are muted so the timeline does not outshout the oxblood frame, and were checked with the palette validator. A still quieter set suggested in review failed it: text and surface could not be told apart.
- There is one "selected" style: a filled pill that slides.
- Corners nest: a 34px frame, 22px sheets, 12px controls, 8px rows, and full pills for switches. Square corners were used until 16 Dec 2026 and rejected in review as dated.
- The type is Familjen Grotesk at 14 px, with Geist Mono at 11–12 px for code, ids and events. Both are self-hosted through `@fontsource-variable`.
- Paper lies on the wall with one small shadow. Only what can be edited or inspected is paper.

### Brands

The Brand picker (chat header, each catalog example, and the palette as "Brand: …") re-skins only the answers and examples, never the Studio chrome: brands belong to the product embedding Parergon, and the Studio's own identity stays fixed so the difference is easy to see. The default is Gallery (the site's own look: oxblood, soft corners); "Parergon" is the SDK with no brand. The other presets are Harbor (deep teal, serif display, 24px radius), Ember (rust, 16px) and Graphite (monochrome, mono display, 10px). Graphite keeps the default chart series: a monochrome brand still needs hue to tell series apart.

## Motion

| Token | Value | Used for |
| --- | --- | --- |
| `--ease` | `cubic-bezier(.22,1,.36,1)` | everything |
| `--quick` | 150 ms | hover, press (scale .98), colour |
| `--fast` | 250 ms | tab indicator, playhead, selection glide, popovers |
| `--slow` | 400 ms | drawer (translateX 14 px plus 2 px blur), frame width, node arrival |

- **Node arrival.** Streamed content fades up out of a 2 px blur (`.sheet .prg-node > *`).
- **Change flash.** Nodes a patch changed get a soft violet wash that fades in 900 ms. A surface that has just arrived gets none: that is plain to see.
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
- **Not done.** No one has tested the Studio with a screen reader.
