# Architecture Decision Records

Format: context → decision → alternatives → consequences. Status: **Accepted** (in force), **Proposed** (needs approval, see the genesis report §15), **Deferred**.

## ADR-001 — Greenfield conventions · Accepted
pnpm workspaces; ESM only; `"type": "module"`; TypeScript strict with `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess` and `verbatimModuleSyntax`; `module: nodenext` (relative imports carry `.js`); target ES2022 so consumers need no downlevelling for modern browsers and Node ≥18.

## ADR-002 — Two published packages, subpath exports · Accepted
`@parergon/core` (framework-free) and `@parergon/react`. Layers from the brief (protocol, runtime, catalog, markdown, charts, adapters) are subpaths. **Alternative:** 9 packages. Rejected for now: version-skew and release overhead without a consumer needing them independently. **Trigger to split:** a standalone consumer (non-JS implementation, server planner) or a dependency that can't be optional.

## ADR-003 — Core has zero runtime dependencies · Accepted
Core is the part every consumer pays for and the part with the strictest determinism requirements. It contains a JSON Pointer implementation (~60 lines), an RFC 6902 subset (~80 lines) and canonical JSON (~30 lines) instead of pulling in packages. **Consequence:** we own these, so they get property tests.

## ADR-004 — Standard Schema for component props; hand-written guards for the protocol · Accepted (14 Dec 2026)
The protocol schema is fixed and internal, so hand-written guards are smallest and fastest and give precise diagnostics. Component prop schemas are author-supplied, so core accepts any `StandardSchemaV1` (Zod 4, Valibot 1, ArkType) and **requires synchronous validation**: an async result is a registry error, because commits must be atomic and synchronous. **Alternatives:** Zod in core (bundle cost on every consumer; couples the ecosystem); JSON Schema + Ajv (Ajv compiles with `new Function`, which conflicts with strict CSP and with our no-eval stance). JSON Schema *export* for planners is provided later via each library's own converter.

## ADR-005 — Flat node map, strict tree · Accepted
Surfaces are `{ id, revision, rootId, nodes: Record<id, node> }`, isomorphic to A2UI's adjacency list. A node has at most one parent, cycles are rejected and the root has no parent. *Revised after external review R2:* while the stream is open, unreachable nodes are **staged**: validated individually and counted in budgets, but not rendered. A later batch may attach them. At `message.end`, remaining orphans are removed with a `surface.orphan-removed` warning. The reachable subgraph must be a strict tree at every commit. **Why a strict tree:** local state, focus and accessibility tree identity all need a unique path per node. **Alternative:** DAG sharing (rejected: ambiguous state ownership).

## ADR-006 — Typed node operations for surfaces; RFC 6902 subset for data · Accepted
`surface.patch.ops`: `upsert` (whole node), `remove` (node id), `setRoot`. `data.patch.ops`: RFC 6902 `add | replace | remove | test`. `move` and `copy` are excluded (rarely produced; they complicate path validation). **Why split:** surface ops map 1:1 to graph validation and state release; data patches must interoperate with AG-UI `STATE_DELTA` and A2UI `updateDataModel`.

## ADR-007 — Pure reducer + thin store · Accepted
`reduce(state, event, ctx) → { state, diagnostics, changes }` is pure and deterministic. The store adds `subscribe`/`getSnapshot` for `useSyncExternalStore` and does no other work. **Alternatives:** Redux/Zustand/signals (see report §5.3).

## ADR-008 — Commit validation + resolved frames · Accepted (14 Dec 2026) · *revised after external review R1, R7*
**Commit** checks shape, registered type, literal-only props against the schema, binding placement, action names, URLs and budgets. Failure rejects the batch. **After each commit** (and each data change), the store derives a **resolved frame**: for every *reachable, dirty* node, bindings are resolved and resolved props are checked against the schema. The node gets `status: "ok" | "pending" | "degraded"` deterministically, independent of React. Renderers only read frames. Schemas are pass/fail: renderers get the host values, never schema-transformed output. *Superseded design:* validating at render time (rejected: violates atomicity, depends on what's mounted, costs render time).

## ADR-009 — Value states via annotations · Accepted (14 Dec 2026)
Resolution yields `present | null | missing | loading | suppressed | invalid`. `loading` and `suppressed` come from host annotations `{ [pointer]: "loading" | "suppressed" }`, applied to that pointer and its descendants, with the longest prefix winning. `0`, `false` and `""` are always `present`.

**Amendment (14 Dec 2026, found in Studio browser review):** `loading` annotations were sticky: a value marked loading at `message.start` stayed "pending" after a `data.patch` delivered it, and forever after `message.end`. Now (a) a data op (in `data.patch` or `surface.patch.dataOps`) that writes at, above or below an annotated pointer clears that pointer's `loading` annotation; `test` ops write nothing; and (b) `message.end` clears any remaining `loading` annotations, so a value that never arrived resolves from data (typically `missing`, shown as "Not available") instead of loading forever. `suppressed` is a policy decision and is never cleared by data or finality. Covered by `test/reducer.test.ts` ("value-state annotations over a stream"); the analytics fixture had encoded the bug (it expected the delivered `users` KPI to stay `pending`); its expectation is now `ok` with the delivered value.

## ADR-010 — Duplicate detection by canonical fingerprint window · Accepted
The store keeps *references* to the last `limits.dedupeWindow` applied events per stream. Canonical JSON comparison runs only when a duplicate seq arrives, so the hot path stays cheap (external review R11). A re-delivered seq inside the window is compared: equal → no-op, unequal → `stream.duplicate-conflict`. Outside the window → `stream.stale-event` (info), ignored.

## ADR-011 — Finality and host revision · Accepted
`message.end` sets `status: "complete"` and closes the stream. Further stream events are rejected. `revise(messageId, ops)` is a host-only store method that runs the same validators and is recorded in the replay log as a `host.revise` entry (R9). `resync(messageId, snapshot, nextSeq)` is the recovery path from `resync-required` (R10).

## ADR-015 — Atomic data + surface batches · Accepted (14 Dec 2026, PRD v1.1)
`surface.patch` may carry `dataOps` (RFC 6902 subset), applied in the same commit as its node ops. Messages carry `dataRevision`, and `data.patch` accepts an optional `baseDataRevision`. **Reason:** prevents frames where layout references data that arrives one event later (external review R3). Recorded as PC-9.

## ADR-012 — Build with `tsc` until bundling is needed · Accepted
Phase 1 emits per-file ESM + `.d.ts` via `tsc -b`. Per-file ESM tree-shakes well in consumer bundlers. tsdown/Rolldown is adopted when CSS or lazy chunks require it (expected in Phase 2) and recorded then.

## ADR-013 — Charts: first-party SVG · Accepted (14 Dec 2026)
Line, Bar, Donut and Sparkline are small first-party SVG components in `@parergon/react` (`src/charts`), not Recharts. **Why:** the whole initial bundle (core + react, React excluded) measures 30 KB gzip, with no chart dependency; every chart is deterministic (SSR-safe), has a computed text summary (`role="img"` label) and a data-table fallback, and falls back to the table over 500 points or more series than colours. **Palette:** six categorical slots per theme, validated with the dataviz skill's validator (lightness band, chroma floor, CVD and normal-vision separation, 3:1 contrast). The light teal initially failed the chroma floor and the whole dark set failed the dark lightness band; both were replaced and now pass every check. Colours are assigned in fixed order and never cycled; legends appear for 2+ series. **Not done:** hover tooltips/crosshair (recommended by the dataviz skill) and per-point keyboard focus. **Revisit if** hosts need zoom, brushing or very large series.

## ADR-016 — Error isolation in non-streaming input · Accepted (14 Dec 2026)
`normalizeMessage` used to reject the **whole message** when any one surface was invalid, so a single bad surface also hid valid surfaces (found in the Studio browser review: an unregistered "Delete" button hid a valid "Switch to Pro" button on a separate surface). The streaming reducer already rejected only the offending event. Now an invalid surface is dropped whole (surfaces stay atomic) with a `surface.invalid` diagnostic naming it, and the message's text and other surfaces are kept, as PRD P10 requires. Test: `reducer.test.ts › error isolation in non-streaming input`.

## ADR-014 — Rust/WASM · Deferred
Gate: a profiled hot path >30% of commit time at the target workload, after a TypeScript optimisation attempt. If adopted, the TS implementation remains the reference and differential tests run both implementations on the same fixtures.

---

## ADR-017 — What an independent review changed · Accepted (15 Dec 2026)
Five review agents and, at the product owner's request, ChatGPT critiqued the SDK and both sites. Each defect was reproduced before it was fixed; the tests are in `core/test/safety.test.ts`, `react/test/regressions.test.tsx` and `react/test/rerender.test.tsx`.
- **Frames are reused by input identity and structural equality**, not by revision counters, which can repeat after `setMessage` or a resync. A node keeps its reference while what it shows is unchanged, and React skips it.
- **Suppression reaches containers.** A suppressed value is removed from any object or array bound above it, and an aggregate it would change resolves to `suppressed`. Before, binding the parent revealed it.
- **Host values win.** `data` and `annotations` props are laid over the message at render, so a stream cannot replace them. `message.start` is accepted only as a stream's first event and cannot lift a suppression.
- **A surface is checked against the catalog that renders it.** A store made without that registry no longer skips validation.
- **A confirmed action sends what the question showed**, even if the surface was patched while the question was open.
- **`sum` over no numbers is `null`**, not 0: "no price" must not read as "free".
- **Nothing promised goes missing in silence.** `Message.refused` records where a refused surface would have stood. Once the answer ends, the reader sees "Part of this answer could not be shown." there, and a failed component keeps its title and says so. The same gap was seen in a ChatGPT answer, whose "interactive experiment" section was empty; ChatGPT then argued for this rule and agreed on the timing, wording and place.

**Rejected from that discussion:** following the stream while the reader is at the bottom (ChatGPT's own page keeps the question at the top, which reads better, and the Studio now does the same), and status badges and a chart repeated as a table, which add weight without facts.

## ADR-018 — One visual world for both sites, and a `Gallery` preset · Accepted (15 Dec 2026)
The product owner disliked the look of both sites. Three directions were drawn on the same answer and "The frame" was chosen: answers hang in an oxblood frame on a gallery wall. Both earlier looks are archived beside their design notes. In the SDK this added the `gallery` brand preset, made buttons follow the brand's `radius` (they were always pills, so a square brand was impossible), and gave callouts a full border and a tinted ground instead of a bar down one side, and gave brands an `accentFill` for filled controls, since a dark-mode accent light enough for text is too bright as a button.

## ADR-019 — Arrival motion belongs to the SDK · Accepted (15 Dec 2026)
**Context.** The product owner made smooth rendering of cards and charts a main goal. Each site had its own animation CSS, so a host that installed the package got none of it; those rules also replayed when a conversation was reopened.
**Decision.** Blocks that land *while a message streams* settle in, at most seven steps of 60 ms apart; a card and its contents arrive as one piece; lines draw, bars rise and rings turn. When data changes, marks glide to their new values (bars in every current browser; lines only where CSS can animate `d`, which Safari cannot, so there they jump). Placeholders for charts and tables reserve room.
**Rules.** What was already there never animates: first render, server HTML, a reopened conversation. Arrivals move only opacity, transform and clip-path. Numbers never count up, because every figure shown must be a real one. `prefers-reduced-motion` turns it all off, and so does `<ParergonProvider motion="none">`.
**How.** `arrival.ts` marks DOM nodes in layout effects and adds no React renders; a mark is removed once it has played. No animation library.
**Rejected.** An animation library (size, for four keyframes). Counting numbers up (shows false values). Fading each word of text (a DOM node per word, and copying or searching text mid-stream suffers).

## ADR-020 — A2UI 1.0 comes in through an adapter that keeps the trust line · Accepted (16 Dec 2026)
**Context.** ChatGPT, asked what would most change whether a senior engineer adopts Parergon, put reading existing protocols first. A2UI 1.0 fits our node map, but in A2UI the agent sends the data model and literals as well as the layout, so a plain adapter would end the one guarantee Parergon has: a figure comes from the host.
**Decision.** `createA2UISession` and `fromA2UI` (core, `/adapters`) turn A2UI messages into a message snapshot. **Message data holds host data only.** What the agent sent is resolved during conversion and can only become literal text, and the validator already refuses a literal in a figure. There is therefore no flag that says where a value came from, and none to forget. The agent reads host data under `/host`.
**Rules.** The agent cannot write under `/host`. Host data does not go back to it: not in an event, nor inside a web address or a Markdown link it wrote. A value shaped like one of our bindings is refused. A password field is refused, because a model that can draw one can phish with it. A refused component is replaced by a short notice, and the rest of the surface stays. Every property without effect is reported.
**Considered.** ChatGPT proposed three provenance classes as a property of each value, and agreed that the host should be able to opt in to agent figures. Keeping the two kinds of data apart gives the same guarantee with nothing new in the protocol. There is no opt-in until someone needs one. It also argued that data the host may receive is not always data the model may show anywhere. Hosts have `suppressed` annotations for that, and the event and link rules close the cases where it would leave the page; per-surface permissions are not built.
**What this does not promise.** An agent can still write a number in a sentence or a label, as it can in Markdown.
**Known limits.** Text computed from an input keeps the input's starting value. Input checks are reported, not run. `updateDataModel` does not overwrite what a person has already typed. Not built: AG-UI, the agent-facing capability messages, and A2UI 0.9.
**Evidence.** All 43 official examples are in the test suite unmodified, each with a list of what is not honoured. A property test sends random messages and checks that no figure comes from the agent; with the trust rules removed on purpose, it and ten other tests fail. The adapter is tree-shaken from apps that do not import it.
**Catalog.** A2UI inputs showed that Parergon had no text input, so `TextField` was added (31 components), with `justify` on `Row` and `size` on `Image`.

## ADR-021 — Soft nested panels, and motion that answers events · Accepted (16 Dec 2026)
**Context.** Review called the cards sluggish, sloppy and "early 2000s". An audit of all 31 components agreed: KPI, form, card, code and callout were one outlined box, figures were the lightest text on their card, gridlines were as strong as the data, and controls did not respond to a pointer. ReUI, Tremor and shadcn/ui were studied as references, and the direction was argued out with ChatGPT.
**Look.** One material: every set of data is a soft panel with a hairline ring and a low shadow. Things of one kind share a panel as connected cells, round outside and tight inside: figures, key-values. Corners nest (18px panel, 12px control, 6px cell), and all follow the brand's `radius`. A panel never sits in a panel: inside a card or a form, contents lie flat. *Charts* give the space to the data: few gridlines, one end point, values on the bars when they fit, bars round at the data end and square on the baseline, and the reading in the header instead of a tooltip. *Tabs* are a pill that slides. Controls are 36px high for a mouse and 44px for a finger.
**Tried first, and rejected in review.** Figures, charts and tables open on the page between hairlines, with square corners. Alignment and type were right, but it read as an old enterprise report. The brand presets had radii of 0, 14, 8 and 2px; they are now 20, 24, 16 and 10.
**A change is shown, not judged.** Up was always green, so a rising cost looked good. The colour now comes only from `goodWhen` in the spec; without it a change is neutral.
**Motion.** Three kinds: arriving (ADR-019), changing and touching. Each answers one event, never a render. A new figure rolls only its changed digits; values that change faster than they can be read are replaced at once. Rows that join fade in; rows that move do not animate. Motion lives outside React's tree (Web Animations, or an overlay that removes itself), so it renders nothing twice and leaves the DOM a fresh render would give.
**Rejected.** Adopting a component library: each needs Tailwind or a large dependency inside someone else's page. The Motion library: nothing here needs it. Interpolated counters: they show figures that never existed. Area fills and gradients under lines: decoration. Animated sorting.
**Cost.** The initial bundle went from 38.79 to 40.60 KB gzip, of 45. Commit p95 was 5.1 ms (5.4 before) with the new components and motion, measured on a quiet machine before the panels were rounded. The rounded stylesheet was compared with the old one on a busy machine, two runs each with the CPU slowed 4x: p95 48 and 68 ms against 130 and 80, so it is not slower, but the 50 ms bar needs a quiet rerun. That rerun came with ADR-022: p95 33.2 ms.

## ADR-022 — One card, one story, and sources in the host's words · Accepted (16 Dec 2026)
**Context.** After ADR-021 an answer was still a pile of small panels: controls, three figures and a chart each in their own. The references that read best put one complete thought on one card. ChatGPT and Gemini were asked to argue against the direction before it was built; both supported it.
**Look.** Panels are white in light themes, so they need a tinted page to stand on; the host owns that page, and a hairline ring keeps them visible on a white one. Inside a card or a form nothing has a box of its own: figures, key-values and charts are parted by space. A figure placed directly in a card leads it. Controls grouped in a card sit in a shallow tray. A line chart on its own leads with its latest reading; beside a KPI it stays quiet, so two figures never compete. Bar charts have no latest value and get no headline.
**Sources.** `DataDescriptor.provenance` (`source`, `asOf`) existed but was never shown. A figure bound inside a described structure now shows it, in every mode. The closest descriptor decides. A source shared by the whole surface is said once; in a card that mixes sources, each names its figures. An undeclared figure says nothing, and no neighbour's source is lent to it. A source is only ever read from the host's descriptors, never from the message.
**Limits.** The line says what the host declared; Parergon does not check that it is true. It does not cover numbers a model writes in prose or in a label. There is no way yet to open the query or the steps behind a figure. OpenUI merged a feature of that kind in November 2026 (PR 1544), so showing provenance is not unique to Parergon.
**Rejected or deferred.** An area fill under lines. A source badge on every figure: noise. A `headline` prop for the model: the chart type already decides. Click to inspect, segmented switches and a confirmation state for forms: later.
**Cost.** The initial bundle went from 40.60 to 41.38 KB gzip, of 45. Without descriptors that name a source, no plan is built.

## ADR-023 — Controls with a feel, seven more components, and docs that run · Accepted (16 Dec 2026)
**Context.** Review found the dropdown square, the slider jumping in steps of five, and too few components that respond. There were no docs pages at all.
**Components.** Added `Segmented`, `Switch`, `Stepper`, `Choices`, `Ranking`, `Gauge` and `Steps` (38 in all). Figures in `Ranking` and `Gauge`, the gauge maximum included, must be bound, as in `Kpi`.
**Motion.** A slider follows the pointer freely and settles on the nearest real step when released; only real steps are ever reported. Pills slide, and rows travel to their new places. Each is short, eased without overshoot, can be interrupted, and is off with reduced motion. Digits roll only where they changed and never count through values that were not real.
**Docs.** `apps/docs` is written in Markdown and drawn to static HTML by the same React components at build time. Each example is one file: the page shows its source and runs it, so the two cannot differ. Component pages are generated from the catalog's own definitions. The build fails on a broken link or heading. No docs framework was added: the pages need one small Markdown reader and a highlighter, and a framework would have brought its own look.
**Limits.** The ends of a `Slider` or `Stepper`, and every label, unit and option, are words and numbers the plan's author wrote; nothing ties them to host data. The prompt helper in the docs is not measured with any model.
**Cost.** The initial bundle is 44.99 KB gzip of 45. The next component has to make room first or load on demand.

## ADR-024 — Less work per update, and shadows Safari can draw · Accepted (16 Dec 2026)
**Context.** With the CPU slowed 4x, updates missed the 50 ms limit. In CI, WebKit could not keep up with ten updates a second and sometimes failed the run.
**Shadows.** Streams that switched off one group of styles at a time found the cause in WebKit: a 2 px blur beside the hairline ring, redrawn for every card below text that grows. It is now a crisp 1 px edge. The wide soft shadow stays, because on its own it cost nothing to speak of.
**Engine.** A component is resolved again only if what its pointers read has changed. The comparison uses data before redaction, because a withheld value that changes can decide whether a total may be shown; a test fails if it does not. Defaults are collected from controls only, and what changed below a component is worked out once per update.
**Measured honestly.** Those engine changes did not move the p95 beyond noise. Most of the fall in that number came from the benchmark: it gave the store and the page two catalogs, so each surface was checked and resolved twice. It now shares one, as the docs tell people to.
**Tried and dropped.** A layer for each card (`will-change`), and smaller blurs: no faster in WebKit.
**Lost and found (25 Dec 2026).** Two days later a design pass put the 2 px blur back and added a third blurred layer, and nothing failed. Drawn tall and at twice the density, WebKit then kept up 4 updates a second of 10, with single updates taking 700 ms. When a digit rolls at the top while a chart changes below, it redraws every card between them, so what counts is the price of one card. A card's shadow now has one blur, tuned to look as the three did, and `packages/react/test/shadows.test.ts` holds it there: about 330 ms, and 8 updates a second. Steps without any blur were faster still, but showed as a second outline.

## ADR-025 — Five hostile reviews, and what they changed · Accepted (16 Dec 2026)
**Context.** Five separate reviews tried to break the engine, the design, the motion, the docs, and the sites on phones and with access tools. Each defect was reproduced before it was fixed.
**Withheld values could be worked out.** A filter, sort or limit on a withheld field showed which rows had it. Such a result is now withheld too. Marks belong to a position, so they now move with their rows when a patch adds or removes others.
**An agent could read host data back.** An A2UI event or link could carry a pointer to it. Pointers are refused in both.
**Right to left was broken in every production build, and tests did not see it.** The bundler rewrote `:dir(rtl)` as a list of languages. The styles now use `[dir="rtl"]`.
**A figure never breaks over two lines.** It shrinks until it fits. The earlier wrap was deliberate, so that nothing overflowed; half a number reads as another number, which is worse.
**API.** `record` is off by default, because the log grew without limit. The brand checker is an entry of its own. Figures lead an automatic answer. Refusals in a stream reach the provider's `onDiagnostic`.
**Kept.** A plan is accepted whole or not at all. One review asked for single bad components to be dropped; a reader would then see a layout nobody planned. The docs had promised otherwise and were corrected.
**Reasons.** Where a chart falls back to a table, it now says why.

## ADR-026 — A total that comes apart, outside the default catalog · Accepted (16 Dec 2026)
**Context.** Every chat product shows a total. None lets the reader ask what is in it without another question.
**Decision.** `Total` opens into the rows it adds up. Pulling one away, or pressing it, shows what the rest add up to. `Statement` is a sentence whose figures are pointers, because the showcase contradicted itself: its sentence said $1.48M while the card, switched to the first quarter, said $1,265,000. Both are in `@parergon/react/extras`, so the PRD's catalog is unchanged and the first load does not grow.
**Rules.** Shapes may travel; digits may not. Each figure shown is a sum of host rows, while a part is in the hand too. A row without a value is counted out loud. More than twelve parts are held together as "29 smaller", with their sum. A withheld row has no part and no trace. What a reader took away is theirs alone: it is not sent, and not kept.
**Engine.** `requiresBindings` was added for props that are objects of pointers. `requiresBinding` would have accepted `{ "total": 99 }`.
**Cost.** Nothing in the first load. Parts follow the pointer and settle on a spring that starts with the hand's speed; it stops with reduced motion, and everything works from the keyboard.

## ADR-027 — Labels that are earned, and figures you can question · Accepted (16 Dec 2026)
**Context.** ChatGPT's answer interface was studied first hand for its pills and labels. One answer about a share price showed two different prices, $324.55 and $323.65, with nothing to say why; a green "Best overall travel choice" label gave no reason. Its source pills cite a passage, not a figure.
**Decision.** A figure in a `Statement` can be pressed: it says how it was made, read from its own pointer, and the source the host declared. With no declared source it says so. `Verdict` is a label whose winner the component works out from host rows. A model names what is judged, never who won; what it was judged on is always in view, a tie is called a tie, and rows without a value are counted as not compared.
**Not built.** Source pills that open on hover: they cannot be reached by touch, and in ChatGPT pressing Enter closes the card that focus had just opened. Ours open on a press and stay in the page.
**Limit.** A model still writes the label's words, so "Best" above the lowest price is possible. The measure beside it is what a reader can check.

## ADR-028 — Cards for a business, found by name and filled from one path · Accepted (16 Dec 2026)
**Context.** A model has to write a chart's title, axes, fields and units, and weak models get some of them wrong. A card for one job knows those already.
**Decision.** A business card takes a path and little else. It finds its fields by name, with a few other names for each, and works out what follows: hours in the air, nights, the sum. `fields` settles any other name. Packs group the cards by business, so a model reads a short list. `suggest` goes further: it reads the data and returns finished cards, so a model may only choose, or not be asked. It is fixed rules, not a model, and gives the same list each time.
**Outside the PRD's catalog.** The PRD names 38 components, and they are unchanged. The extras, packs and `Design` are entries of their own and add nothing to the first load.
**Wrong is worse than empty.** A hostile review ran the first version and found false figures: dollars added to yen, a line total multiplied again, a parcel "arrived" because its last event had happened, doses dropped in silence. The rules that came of it: nothing is added across currencies; a total the host gave is the one shown; a row or field that cannot be read is counted aloud, and where a sum needs it there is no sum; an ambiguous name is not an alias (`energy` may be kilojoules, `duration` may be seconds); figures keep the precision they came with.
**Withheld values.** The engine already refuses a total that rests on one. A card adds up for itself, so a bound value now says where something was taken out, by place and never by value, and the card works nothing out around it.
**Not measured.** Whether a small model does better with packs or suggestions has not been tried with real models.

## ADR-029 — A model may design a card, from parts that are ours · Accepted (16 Dec 2026)
**Context.** No catalog has a card for everything.
**Decision.** `Design` takes a layout: what goes beside what, and which field plays which part. It is data, checked like any other props; there is no markup, style or code in it. A label or unit with any sign for a number in it is refused, the record's own currency wins over the one named, and a field the record lacks is not echoed, since its name would be the model's words.
**Layouts are plain lists.** The limit on how deep props may go is a safety limit, so it was not raised. A list is a column, and a list inside it is a row.
**Limit.** `title` and `label` are still the model's words, as in every component. "Best price" above a figure is possible, and so is a number spelt out.

## ADR-030 — A landing page at the root · Accepted (17 Dec 2026)
**Context.** The root of the site was the showcase, which shows what an assistant feels like but never says what the project is.
**Decision.** A prerendered page takes the root, and the showcase moves to `showcase/` with old links sent on. Its frame was first drawn from the characters of the real plan; the product owner rejected that the same day, and a plain frame replaced it here and in the Studio.
**Cost.** One more app to build and test. It uses the packages as they are and adds no library.

## ADR-031 — The prompt is written from the catalog · Accepted (17 Dec 2026)
**Context.** Every host had to write its own prompt, and the sample in the docs listed props with nothing about what a component is for. None of the 38 built-in components said so anywhere a model could read it.
**Decision.** `@parergon/react/prompt` is an entry of its own, so the first load does not change; the lines about the built-in components live there for the same reason. A prop that must be bound is shown as `DATA`, never as a number, and one that names a field as `FIELD`. A model replies with a tree and not with ids and references, and the tree is turned into a surface. Nothing in a reply is mended: it is accepted whole or sent back.
**Values stay out.** The data is described by name and kind, as the threat model asks for a planner (T10). Even the number of rows is only said roughly, since an exact one is a figure a model could repeat. Field names are shown.
**Trial.** One small model and sixteen questions, in [prompt-trial.md](prompt-trial.md). It is not a benchmark.
**Limit.** A pipe cannot group rows. ADR-032 answers that.

## ADR-032 — Sums between figures are components, and a checker reads meaning · Accepted (17 Dec 2026)
**Context.** ChatGPT and Gemini, asked for seats left or hours by team, could only hedge: a pipe ends in one figure from one list. Their answers to each other's questions then passed every check and were wrong in meaning ([prompt-trial.md](prompt-trial.md)).
**Decision.** `Derived` takes one figure from another, and `Groups` totals rows by a field. They are components and not pipe steps, so the protocol does not change, nothing is added to the first load, and the working is on show beside the result. A unit can say how a figure is stored (`"USD/100"`, `"ratio"`). `checkPlan` compares a plan with the data's own words, units and currencies, and refuses only what it can be sure of: a field named `_cents` is in cents, while 0.9 in a field named `fee` may be nine tenths of a percent.
**Values stay out, with three exceptions.** The model hears how long dates run for in coarse words ("a week or less") and that a number lies from 0 to 1. A refused plan is told how the data spells a word it used, and which currency its rows are in. The host can name fields whose words it may hear.
**Declined.** Merging look-alike components such as Progress and Gauge, as both models asked: it breaks plans that name them. Choosing components by the data before asking: packs do that, and the host knows its subject.

## ADR-033 — Analysis components say what the data cannot carry, and every state has a picture · Accepted (17 Dec 2026)
**Context.** A chart that draws whatever it is given makes a guess look like a finding. ChatGPT and Gemini were asked what was missing, and both named analysis: distributions, groups over time, forecasts, tests.
**Decision.** `analysisSet` has ten components. A model names fields and never gives a figure or a conclusion. The component does the sums, says the result in a sentence, and says when there is not enough: no box for a group under 20 values, no usual range under 20 points, no winner while the range crosses zero. "How this is worked out" opens to the sums themselves.
**Methods.** Percentiles by linear interpolation. Individuals chart limits at 2.66 mean moving ranges. Newcombe's interval for two shares, checked against his published example, with Bonferroni when several are compared with the first. Far values beyond three times the interquartile range are gathered. Minitab's help advises at least [20 values for a box plot](https://support.minitab.com/en-us/minitab/help-and-how-to/graphs/boxplot/before-you-start/data-considerations/). Sources on control charts ask for anything from 10 to 30 points, so 20 there is our choice, as is ten events for a test. Eight points in a row on one side of the average is the usual sign of a change. In a simulation of plain noise it spoke up in a quarter of charts with 90 points, so the number grows with the points, to about one false alarm in twenty charts.
**Reviewed.** A reviewer who had not written it proved fourteen faults before release, each now a test: rates multiplied to a hundredth of what they are, a withheld first version replaced by the next one in silence, shares over sums with a part missing, rows drawn backwards when a query gave the newest first, and limits rounded away. A missing part now stops the claim, not only the part.
**Limits.** The test assumes its size was fixed beforehand, and the component cannot know: it says so. Retention takes the rows as complete. The control chart assumes neighbouring points do not depend on each other, and a slow rise will set it off.
**Gallery.** Each component is drawn as it should be, crowded, with one row, with long names, with gaps, empty, loading and withheld, in two themes, three widths and both directions. It found four older components that broke with long names. Pictures are compared with those of the last version that passed, built on the same machine, and none are kept in the repository: they would differ by system and grow it with every change. The cost is building two versions in CI.
**Declined.** Cutting `WhatIf`, as ChatGPT advised: its formula is already on show. A second axis on `Pareto`: each bar starts where the last ended, which shows the same climb on one scale. Making forecasts: a method chosen without knowing the data is a guess.

## ADR-034 — The site moves to a Worker, and the Studio can ask a model · Accepted (17 Dec 2026)
**Context.** The Studio could only replay recorded answers. A live answer needs a key, and GitHub Pages can keep none: whatever it serves, anyone can read.
**Decision.** One Cloudflare Worker serves the built site and `/api/ask`. The endpoint takes a question and nothing else. The rules, the data's description and the model are fixed on the server, the plan is checked there, and it is asked for once more when it is wrong. A plan that is wrong twice is not sent. The browser draws the figures from its own copy of the data. `@parergon/react` still calls nothing.
**Model.** `gemini-3.5-flash-lite` answered in one to five seconds on the day it was tried, with plans that passed. `gemini-3.8-flash` took 33 to 60 seconds and refused one question in four for load. That is one day and a few questions, not a benchmark.
**What reading the answers found.** Four plans passed the checks and misled: all regions under "missed their target", $0 for March because a day was compared with months, a donut with one category twice, and three regions in one line. The last three are now caught by `checkPlan`. The first needs a field that says how far off the target is, because a pipe cannot compare two fields; the sample data has one, and yours may not.
**Limits.** 6 questions a minute and 30 a day for each address, 400 a day for the site. An address is kept as a salted hash until the day ends.

## ADR-035 — A figure must cover what it says, and fixed questions test it · Accepted (17 Dec 2026)
**Context.** A plan can be valid and still mislead: zero for a word the data never uses, a total that skips the rows with nothing in them, one currency called the whole. An outside review by ChatGPT put this first.
**Decision.** `checkPlan` asks what each figure leaves out. Leaving out is allowed when the label says so. Refused: a filter for a word that neither a row nor the app vouches for, dates beyond what the rows hold, a number compared with a word, currencies added up with or without a unit, "/100" on an amount nothing says is in cents, sums over missing values, and rates or averages that are summed or averaged.
**The suite.** `tests/semantic` holds 24 questions. Each has right plans, wrong ones, and what the finished page must and must not say. Rendering and meaning are scored apart, because every wrong answer here renders. The questions are ours, so they show what we thought to ask.
**What it found.** An average of monthly averages, when the suite was written. Then the first real model: six of 24 answers were incomplete or wrong and passed, such as US and Canadian dollars added together with no unit, and conversion rates of three channels added up to 34%. A later run found the opposite fault: a correct division refused because its unit, "ratio", was read as that of the two figures in it. Each is now a case or a test.
**Still open.** A title can claim what the rows do not bear out. Reading claims needs a model, and a model cannot vouch for a model. It is in the suite as a known fault.
**AG-UI.** The adapter takes a declared part of AG-UI 1.0: text, tools, runs, snapshots and, if the host asks, state. The genesis brief has surfaces travelling in CUSTOM events. They are not read, because a model may have written them.
**Packages.** Both are at `0.1.0-alpha.0` and still private. `scripts/consumer.mjs` packs them and installs them with npm outside the repository, under React 18 and 19, in CI.

## ADR-036 — Other layouts for one answer, and a trial of which people read best · Accepted (17 Dec 2026)
**Context.** The next aim was set as interfaces that learn: preferences, reinforcement, simulated users, agents that criticise each other. All of them need a layout that can be swapped without changing the answer, and a measure of which is better. Neither existed. ChatGPT, asked to review the aim, put these two first and advised against the rest for now.
**Decision.** `packages/trials`, private and apart from the packages an app installs. Core and React know nothing of it.
- **Rewrites.** Eight fixed rules make other layouts of one answer, one change each. A separate reader, `factsOf`, lists what each layout tells a person: names, figures, units, headings, order. A layout is kept only when the lists match. What it adds or moves must be declared, and the order of time is never broken. `checkPlan` judges it as it would a model's plan.
- **A record.** Each layout has one: its parent, its steps, a hash, and nothing the answer says. The steps make the layout again, or are refused.
- **A trial.** One comparison: the chart, or a table of the same figures. Four kinds of question over made-up rows, each asked once in either layout, in an order drawn beforehand. The measure is right answers. Giving up, running out of time and leaving all count as not right. It is a pilot, and cannot name a winner. [The protocol](trials-protocol.md) was written before anyone took part.
- **A report.** People are the unit, not answers. Nothing is said of a layout until 699 people have seen both. The ranges hold however often someone looks, and the four comparisons share one chance in twenty of being wrong. When more than one pair in twenty is left half done, no result is given.
**What was wrong with the first version.** It had five kinds, seven rewrites and ten comparisons, and would have needed more people for a vaguer answer. A hostile review then proved fifteen faults in it. Among them: a layout could name a best row by a figure the reader was never shown, a donut rounded two values to the same text, a file could claim a layout nobody saw, people who left because of a layout made it look better, and on a phone a bar chart lost most of its names. Each is fixed and has a test.
**Same facts, not same reading.** The check shows that a layout says the same. It cannot show that it is as easy to read, and does not claim to.
**Not built.** A bandit, preference learning, a reward model, simulated users as evidence, and any layout promoted by itself. Each needs a difference to learn from, and none has been shown. Simulated people are used only to test the sums, are marked, and are never added to real ones.
**When to drop it.** If enough people take part and no layout is better by a margin worth having, or only one trick on one kind of question is, then one fixed layout is the right answer and choosing between them is not worth its cost.
**Limits.** No person has taken part yet. Answers stay in the browser until someone exports them, so a file can be made up: a report trusts whoever sent it, though not its sums. The people who take part will not be a sample of anyone. The figures are short and tidy, which real ones are not.
**Also.** A pipe step could not name a field with a space or an accent, such as "Fuel cost", so such a column could not be sorted or added up. It can now.

## ADR-037 — An answer is read again by a model that did not write it · Accepted (17 Dec 2026)
**Context.** The next aim asks for answers that are criticised and repaired before they are drawn. Half of it existed: `checkPlan` refuses, and the model gets one more try. What it cannot see is an answer that breaks no rule and misses the question.
**Decision.** `answerWith`, in `@parergon/react/prompt`, runs both around a model call the host gives it. The package still calls nothing by itself, names no provider, and nothing is added to the first load.
- **The checks stay the gate.** The reader can object and nothing else. A changed answer passes the same checks or is dropped. This does not go back on ADR-035: a model still vouches for nothing.
- **It can only cost time.** A reader that fails, is late or makes no sense leaves the answer as it was. There is one round, so two models cannot argue on.
- **A record.** `steps` holds every reply and what was found in it, for a host that wants to learn what its model gets wrong. Parergon stores none of it.
**Evidence.** The rule for shipping was committed before the 18 new questions were asked. 46 of 54 right before, 50 after, none spoiled. That is small, and [the trial](prompt-trial.md#a-second-reader) says what it does not show.
**Not built.** Separate critics for layout, accessibility and looks, as the aim lists. Accessibility is tested in the components, where a plan cannot change it. For layout and looks there is no right answer to score a critic against until people have taken part in the trial of ADR-036.
**When to drop it.** If a larger set of questions shows no gain, or a second try without an objection does as well.

## ADR-038 — Cards for an agent at work, outside the default catalog · Accepted (17 Dec 2026)
**Context.** A proposal asked for an interface vocabulary for assistants that are always on: eight catalogues of ten components, and fifteen to begin with. Parergon had charts and business cards, and nothing for a plan, a source or a request to act.
**Decision.** The fifteen are in `@parergon/react/agents`, in six packs. They are built like the business cards (ADR-028): one path to a record, fields found by name, and nothing filled in. The PRD's catalog and the first load are unchanged. A pack alone adds 4.3 to 8.4 KB, all six 17.3 KB, and the styles 3.4 KB.
**Names.** Ours carry no "Card", as elsewhere: `Source` (SourceCard), `Citations` (CitationCluster), `Evidence` (EvidenceMatrix), `Brief` (ResearchBrief), `TaskPlan`, `RunLog` (ExecutionTimeline), `ToolCall` (ToolCallCard), `BackgroundRun` (BackgroundRunCard), `Approval` (ApprovalRequest), `Changes` (ActionDiff), `Automation` (AutomationCard), `EventFeed`, `Memory` (MemoryCard), `Artifact` (FileArtifact), `Insight` (ProactiveInsight).
**The card collects an answer and allows nothing.** The proposal set that limit, and the engine already works so: a handler belongs to the app. Three things had to be added, because a model writes the plan the card sits in:
- A button's payload must be exactly the id on show and the button's own word, and all buttons must name one action. Otherwise a person could read one request and answer another, or decline and have it approved.
- A card that asks takes no `fields`, `unit` or `title` from the plan. `fields` could have pointed "risks" at nothing, and the risk would have been gone without a word.
- A request cannot be answered while something that matters is withheld or unreadable, or after it changed until it has been read again.
**A review found more, and the first version was wrong.** An independent reader wrote 93 tests that should have held and did not. The worst: the path of a file to delete was never shown; a second name for who gets a file was dropped; a change seen through a moment of loading was missed; a question about $20 could be confirmed after the amount became $2,000; and `Changes` took a button that could send an approval under any label. The tests are kept in `agents-review.test.tsx`. From them: an approval shows all of its record, one answer belongs to one version of it, declining is always offered, and the other agent cards take no button.
**What stays open.** Only the app can know which of its records is the request, and a general `Button` can still name the app's action. The docs say to give that action a `confirm` in the app's own words.
**Wrong is worse than empty, again.** Evidence counts sources and does not say what is true. A run shows no time left and no "2 minutes ago". A failure folded away is named on the fold.
**The live answers are not told of them.** No agent is at work in the Studio's sample data, and a longer prompt costs accuracy and quota.
**Not built.** The catalogues for teams and for an inbox, and most of the other 65 components. A graph of agents that start others needs its own study: none of our forms draws one well on a phone.
**Not measured.** Whether a model picks these well: no real model has been asked. Whether people decide better with the approval card: no person has tried it.

## ADR-039 — Runs: places held for artifacts, every attempt kept, snapshots that are checked again · Proposed (18 Dec 2026)

**Context.** A v2 proposal asked for artifact-first streaming, durable sessions, Workers, Arrow, GPU charts and Angular together. A review of it put artifacts and the protocol first, as everything else depends on them (genesis/V2_PROPOSAL.md).
**Decision.** A run is told by its own events beside the message stream, in its own `seq`, reduced by a pure function like messages are. An artifact is reserved with the size it will have, then hydrated with a surface, host data and lineage. Each revision must be newer than the one before. Prose places artifacts with `[[artifact:<id>]]`. A step keeps every attempt, and success after a failure is `recovered`. A reset forgets the turn it threw away. The end turns a place still waiting into `missing`. A snapshot holds what a reader sees and the last `seq`. It is checked again when it comes back, and resuming from it ends where a full replay ends. Typed artifacts (metric, series, table) compile into ordinary surfaces, so they pass the same checks.
**Why apart from messages.** Message and run events have different owners. Prose comes from the model; artifacts come from the host's tools. Keeping them apart also keeps the first load where it was: `@parergon/core/runs` and `@parergon/react/runs` load only when used.
**Not chosen.** Durable Objects, SSE versus WebTransport, Workers: transport and deployment choices, left to the host. A fourth rendering mode: typed artifacts become surfaces instead.
**Not measured.** CLS over a recorded run in a browser. A real model writing anchors.

## ADR-040 — Charts: one checked description, any painter, a table for every chart · Proposed (18 Dec 2026)

**Context.** P1 of the v2 order (genesis/V2_PROPOSAL.md). The catalog's charts each work out their own scales and labels, and nothing can draw a long series.
**Decision.** `normalizeChart` checks a `ChartSpec` against its rows and returns one description: x kind, series with stable ids, a domain with round ticks, short labels that stay apart, and every row as a table. Each field declares what it is; nothing is guessed from how a number looks. Two units on one chart are refused, never a second axis, and `splitByUnit` splits them. A line longer than the painter shows is thinned with LTTB, keeping both ends and every gap, and the chart says it is an approximation. A painter implements `ChartAdapter` (mount, update, resize, setHighlight, setFocus, pixelToIndex, getPlotBounds, export, destroy) and takes its geometry from `placer`, so SVG and Canvas draw alike. The React shell owns what is read: title, legend, tooltip, keys row by row, table and note. `VizGroup` highlights series by id across charts and prose.
**Not chosen.** WebGL and WebGPU painters, a million-point promise, a second axis. ECharts stays rejected (size, canvas without text).
**Not measured.** Frame times for Canvas on a slow phone. Whether readers prefer the table or the keys.
**Separate entries.** `@parergon/core/viz` and `@parergon/react/viz`; the first load is unchanged (44.99 KB).

## ADR-041 — The workspace: column tables, a grid that shows a window, and Brush-to-Ask · Proposed (18 Dec 2026)

**Context.** P2 of the v2 order (genesis/V2_PROPOSAL.md). Readers want to scroll and sort a large result, and to point at part of a chart or table and ask about it.
**Decision.** `columnize` reads rows into columns by declared type: figures into a Float64Array with a mask for empty cells, the rest as text. A value of the wrong kind refuses the table. `sortIndex` and `filterIndex` return row numbers and never copy rows. Sorting is stable, and empty cells go last both ways. `summarize` totals only what adds up: a percentage, a ratio, a rank or a time gets an average, never a sum. `ParergonGrid` keeps only the rows in view in the page and follows the ARIA grid pattern. `askAbout` turns a selection on a grid or a chart into a draft question and context. By default the context carries the selection's shape and no figures; `includeFigures` adds figures the host computed.
**Why no Arrow.** Typed arrays give the speed that matters here with no dependency. Arrow can come in when a benchmark asks for it.
**Built since.** Filters in the header (typed text and ranges, unparseable figures left out, filters carried into Ask context), column resizing by pointer and keys, and column input read by the shape of an Arrow table (`ColumnSource`), with no Arrow dependency: 64-bit integers only while exact, dates for time columns. The drawer and dock: ADR-043. Sorting by several columns: a modifier press adds or cycles a further key, and a Sort button does the same without one. Only the first key carries `aria-sort`; the others are described in words, and a status line announces the whole order.
**Not measured.** Scrolling on a slow phone. Whether readers find Shift-select.

## ADR-043 — The dock and the drawer: artifacts kept beside the conversation · Proposed (21 Dec 2026)

**Context.** P2's last part (genesis/V2_PROPOSAL.md, review §5.3). In a chat, a generated artifact scrolls away with its turn. The review asked for an inspectable object with a lifecycle (created, hydrated, inspectable, pinned, compared, exported), where pinning keeps identity and lineage and a pin says whether it is current, historical or a stale snapshot; and for a drawer sized by ResizeObserver and ordinary layout, never by a View Transition finishing.
**Decision.** Core (`@parergon/core/runs`): a `Pin` is a copy of one hydrated revision under its identity (`runId/artifactId`) with its lineage; pinning again replaces the copy in place; at most 24 pins. `freshness(pin, live)` is current (same revision live), stale (a newer revision live) or historical (nothing live: a restored or closed conversation). `serializeDock`/`hydrateDock`: a dock that comes back is untrusted, every pin is checked and its surface validated again, and a pin that fails is dropped with a diagnostic. React (`@parergon/react/runs`): `ParergonWorkspace` (controlled or not) gives every hydrated artifact Pin and Open, shows the dock above the conversation, and opens the drawer as a layout column so the conversation narrows instead of being covered. The drawer has Explore, Data & lineage (source, as of, rows, revisions, the query shown and never run, the data) and Compare (two pins, or a pinned revision beside the live one, with differences of source and time said in words). Escape closes it and returns focus; its edge is a separator for pointer and keys. When the workspace is too narrow for both, measured on the workspace itself, the drawer is a sheet from the bottom. It enters with a CSS transition that never decides its size; reduced motion is instant.
**Export and promote (built).** Download JSON writes the artifact as data with its lineage and revision (`exportArtifact`); promote is the host's `onPromote`, named by `promoteLabel`, and absent without it. Neither sends anything anywhere.
**Not chosen.** Comparing values (that is the diff engine ChatGPT ranked next); View Transitions.
**Not measured.** Whether readers find Pin. The drawer on a slow phone.

## ADR-042 — The experience layer: the host sets the feel, Parergon keeps the meaning · Proposed (18 Dec 2026)

**Context.** The same answer can sit in a plain support chat or in an analytics workspace, and should not move the same way in both. Reviewed with a second model before building (V2_PROPOSAL.md).
**Decision.** `<ParergonExperience>` sets a profile (`quiet`, the default; `balanced`; `expressive`), a density and a motion policy for everything inside it, and may be nested. Components name events (`tool.start`, `tool.complete`, `tool.recover`, `artifact.hydrate`, `citation.expand`, `chart.reveal`, …), never animations. A recipe maps an event to a primitive (fade, rise, scale, clip, stroke, crossfade, none), a duration of at most 900 ms, an easing and a stagger of at most 120 ms. Hosts adjust recipes as data. `checkRecipe` refuses anything else and falls back to the profile's recipe. A model chooses none of it.
**Invariants.** Animation never delays, changes or decides state. Every animated experience has an immediate one: the reader's reduced-motion setting makes changes instant rather than faded, and no profile overrides it. A nested boundary can turn motion down, never back on. Nothing grows in a way that reads as a measurement: a chart is revealed from the start of its line. A run restored from a snapshot does not move.
**Streaming to settled (built).** Settling is a content commit, not an entrance: finished blocks keep their nodes, only a block that first appears during the stream fades in (`message.stream`), the caret has no width, and a structural correction at the end is immediate. Scroll following belongs to the host.
**Coordinator (built).** Split in two: a pure planner (requests, policy and what is moving in; a small declarative schedule out; no clocks) and an executor that owns start, interruption and clean-up, with an injected clock for tests. `planMotion` and `createMotionCoordinator` in `@parergon/react/experience`; one coordinator per boundary; run steps, marks and artifacts use it, played with the Web Animations API, at most six moving at once.
**Datum ids and the bar ↔ line morph (built).** `ChartSpec.datum: { key }` names each row's observation: plain, unique across the chart's rows, all text or all numbers (1 and "1" are never one id), never made from a row's position. Bad ids never refuse a chart; it draws and `identity` says why. `morphPlan` allows a morph only when meaning is kept: a bar chart and a line chart, one bar per observation (no groups), upright, the same x dimension and series, and every kept observation at the same place along the axis; otherwise a crossfade with a code (`missing-datum-identity`, `duplicate-datum-identity`, `incompatible-x-dimension`, `unsupported-mark-topology`, `incompatible-grouping`). The SVG painter contracts each bar to its line vertex as the line appears; the line is drawn whole with its own gaps, never as an interpolated path; the axes switch at the midpoint, never with interpolated ticks. Something new mid-motion jumps atomically to the committed chart and moves from there, never from presentation geometry. A second review shaped these rules. The Canvas painter draws at once.
**One identity check, updates and reveals (built).** `correspond` is the single correspondence check; `morphPlan` (change of mark) and `updatePlan` (new values: same mark, direction and unit) add only their own rule. New values move each mark to its new place in balanced and expressive profiles (`chart.update`; quiet stays instant). It is a move, never a count, and the tooltip and table show final values at once. Values arriving faster than twice the move's length are drawn as they come, so a stream never reads as a trend; a line whose gaps change and an area are drawn at once. **Revised:** "nothing grows" now reads "nothing counts": on first reveal bars grow from their own baseline (up, down, or sideways), as the catalog's bars already did, because a wipe across the plot is arbitrary for bars; lines still draw from the start of the reading direction.
**Chart and table (built).** One artifact, two views, the same observations: the reader's row and picked span are shared, kept across the switch, and found again by datum id when the data changes (`carryRows`; without ids only while the x values are unchanged; a row that is gone releases the selection rather than passing it to a neighbour). Rows past the 500 the table shows stay selected, and the table says so. The new view fades in (`chart.view`: quiet none, balanced 200 ms, expressive 260 ms). No mark-to-row motion: a row holds a value for every series, so a bar flying into a row would claim a one-to-one link that grouped charts do not have.
Host recipes never bring motion back where the policy has reduced or disabled it.
**Not measured.** Frame times on a slow phone; whether readers prefer one profile to another.

## Technology decision matrix

Scores: + good, 0 neutral, − poor, for this project's constraints.

| Candidate | Perf | Bundle | Maintenance | Maturity | Compat | DX | Extensibility | Verdict |
|---|---|---|---|---|---|---|---|---|
| Hand-written protocol guards | + | + | 0 | n/a | + | 0 | 0 | **Adopt** (core) |
| Zod 4 in core | 0 | − | + | + | + | + | + | Reject in core; supported via Standard Schema |
| Valibot in core | + | + | + | 0 | + | 0 | + | Reject in core (coupling); supported |
| Ajv / JSON Schema runtime | + | − | 0 | + | − (CSP: `new Function`) | 0 | + | Reject at runtime |
| Standard Schema interface | + | + (types only) | + | 0 (young spec) | + | + | + | **Adopt** |
| Custom store + uSES | + | + | 0 | + | + (React 18/19) | + | + | **Adopt** |
| Zustand / Redux | 0 | 0 | + | + | + | + | 0 | Reject |
| `tsc` emit | + | + | + | + | + | 0 | 0 | **Adopt** Phase 1 |
| tsdown (Rolldown) | + | + | 0 (0.x) | 0 | + | + | + | Adopt when needed |
| Vitest 5 | + | n/a | + | + | + | + | + | **Adopt** |
| fast-check 4 | n/a | n/a | + | + | + | + | + | **Adopt** |
| unified/remark/rehype | 0 | − | + | + | + | + | + | Adopt, lazy |
| markdown-it / marked | + | + | + | + | 0 (HTML strings) | + | 0 | Reject (innerHTML path) |
| Recharts | 0 | − | + | + | + | + | 0 | Evaluate Phase 3 |
| ECharts | + | − | + | + | 0 | 0 | + | Reject (size, canvas a11y) |
| Radix primitives | + | 0 | + | + | + | + | + | Adopt per-primitive |
| Turborepo | + | n/a | 0 | + | + | 0 | 0 | Defer |
| Rust/WASM | ? | − (wasm blob) | − | + | 0 | − | 0 | Defer (ADR-014) |
| Apache Arrow | + (large data) | − | 0 | + | 0 | − | 0 | Defer |

## ADR-044 — Angular: a second renderer on shared definitions · Proposed (21 Dec 2026)

**Context.** The v2 requirements ask for Angular beside React, with a tested version policy. A second renderer that kept its own copy of the component definitions would drift from React: a model told one set of rules would be checked by another.

**Decision.** The definitions (prop schemas, which props must be bound, accessible names), the schema builder and number formatting move to `@parergon/core/catalog`, with no framework in them. Angular takes its definitions from there. React keeps its definitions written beside its components and a test requires every shared definition to equal core's, field by field and schema by schema, so a drift fails CI. `@parergon/angular` is a standalone-component package on signals: `<parergon-message>` takes a finished message or a core store, builds frames with core, and draws each node in markup identical to React's, so one stylesheet serves both (it is copied from the React package at build time). It is compiled in Angular's partial format with ng-packagr and strict templates. Tests run in Vitest through the Analog Vite plugin with TestBed, zoneless. An example app is built ahead of time against the built package in `pnpm verify`.

**Version policy.** Angular 22 only, the version it is built and tested with. Angular's compiler needs TypeScript 6.0, so the Angular packages carry their own TypeScript while the rest of the repository stays on 7. The Analog plugin imports TypeScript without declaring it; `packageExtensions` declares it so each Angular package gets its own.

**Not built (at the time; ADR-051 built them).** CodeBlock, Citation, Image, Checklist and Timeline, the chart workspace, the grid, runs, the workspace, source lines, brands and motion profiles. A type it does not draw shows its words, and the registry it ships refuses the rest, so nothing is silently dropped. ng-packagr is deprecated in favour of the CLI's library builder; it still builds, and moving is a change of tool, not of output.

**Failed on the way.** React taking its definitions from core by reference cost 0.2 KB gzip on first load (definitions apart from the components compress worse), which put the React entry over its 45 KB budget (it was at 44.99). A more compact form of the shared definitions compressed worse still. Moving the schema builder and formatting to core cost nothing, so only the definitions stay written twice, held equal by the test. A standalone component that draws itself recursively was not found in its own template under the JIT compiler the tests use; importing itself with `forwardRef` fixes it in both compilers. Strict template checking in the AOT build caught two loose index types that the JIT tests could not.

**Charts (since).** The catalog's four charts are drawn in Angular from geometry in `@parergon/core/catalog`: pure functions that return ticks, paths, bars, slices, labels, readings and the summary sentence, or a table and the reason a chart would mislead. React still computes its charts in its own components, for the same first-load reason as the definitions, and a test renders nine data shapes in React and compares every path, bar, label, reading and summary with the core geometry. Moving React onto the shared functions is open; it needs measuring against the budget first. Drawing them side by side found a bug both shared: a donut in a half-width card took its layout from the whole message's width and broke its legend letter by letter; a donut now answers to its own width.

**Layout review (since).** A strict review of the Angular example at 375, 642 and 1280px, in light and dark, found that `<parergon-message>`, a custom element and so inline by default, was not a size container: every container query in the shared stylesheet was off in Angular. The first donut fix (ordering its narrow rule) looked right only at one width; the review at the others found it. Fixed together: the host is a block; chart grids stay one column below a 640px message; the donut's row (not its figure) is its container, so the card's padding keeps the message's measure; names are fitted by letter widths in both renderers, kept equal by the shared-charts test, within React's 45 KB first load (13 bytes to spare).

**Markdown (since).** Angular draws text from the same sanitized tree as React, through `@parergon/markdown`. No Angular Markdown library was used: each would bring its own parser and sanitizer, and the two renderers would drift. Angular has no runtime JSX, so the tree becomes DOM through one small patcher: it creates elements and text nodes (MathML in its namespace), never parses HTML, and reuses a node when its tag matches. That reuse is what keeps a streaming paragraph from fading in again with every word, since the stylesheet fades a block only when it is inserted. React's choices (links by policy, blocked images, tables in a scroll region, code frames, task-box names) are made tree to tree before the DOM is built. A shared-sample test caught two differences the unit tests had not: React drops whitespace between table rows and writes alignment as a style; Angular now does both. Failed on the way: the example's maths showed as red error text, because `\f` in a JavaScript template literal is a form feed; it now uses `String.raw`.

**Controls and actions (since, 22 Dec 2026).** Every control of the catalog, Tabs, Accordion, Ranking, Gauge and Steps are drawn, and host actions run with React's rules and words: registered names only, a question first when the app sets one, the payload fixed at the press and checked as it is sent, one press one run. A parity test draws twenty surfaces and the confirm flow in both renderers and compares elements, attributes and text. Motion is ported and off under reduced motion. Slider positions and field values are set after render, so server HTML would lack them; server rendering has not been tried.

## ADR-045 — Linked calculations and shared selection · Proposed (21 Dec 2026)

**Context.** A ChatGPT teardown on 21 Dec 2026, asked for what Parergon lacks against a hand-built briefing (two tickers and a trip budget), ranked "one selection shared across components" first and "a calculation graph across controls" seventh. Both were possible only by hand: a `Select` could filter several components, but a click on a table row could not, and a figure built from two controls needed a `Derived` per step with nothing able to read its result.

**Decision.** Local state is the one graph. A `Calculation` writes its result to state under its `stateKey`; a selection is a state key too (`selectKey`, first value `defaultSelected`) on Table, Ranking, LineChart, BarChart and DonutChart. So filters, charts, tables, KPIs and other calculations follow both through `{ "state": … }`, the way they already followed a control, with no second store and nothing sent back to the server. The engine works every calculation out in dependency order inside the frame, before anything reads it, so one change moves them all together.

**No literal numbers.** Every term must be a binding or a state key; validation refuses a typed number (`binding.required`). The model can say how a figure is put together, never what it is, so it cannot write a rate or a price into the sum.

**Where a control starts (amended 22 Dec 2026).** That was not enough. The model types a control's range and first value, so two sliders fixed at 4,200,000 and a `max` of them read "Revenue $4,200,000", with working, and passed every check. Refusing typed ranges would refuse every honest "what if", so the figure says what it rests on instead: the frame carries `given` for each term (`suggested` until the reader sets the control, then `chosen`), it passes through chains and unseen nodes, and the line under the working reads "Rests on suggested values: Q1, Q2". A default bound to host data is not marked, and a second control with the same key cannot unmark a typed one.

**A closed list, not expressions.** `how` is add, subtract, multiply, divide, min or max, with 2 to 8 terms. An expression language would need a parser, precedence and a sandbox, and a reader could no longer see the working; a longer sum is a chain of named steps, each on show. A switch counts as 1 or 0, which is enough to include a cost or leave it out.

**Loops and keys.** Calculations that read each other in a loop are left blank with `calc.cycle`; the rest of the graph still works. A second calculation with the same key is degraded with `calc.duplicate-key`. Dividing by zero, a missing term or an overflow blanks that calculation and says which term stopped it. Results are rounded to 12 significant digits, so 0.1 + 0.2 reads 0.3.

**Units.** Terms that are added, taken away or compared must share a unit (a term without one takes the result's); multiply and divide may mix them, since days times yen a day is yen.

**Units that divide (22 Dec 2026).** `USD/100` draws cents as dollars, and the model writes the unit, so it could draw $1,482,000 as $14,820. It is now refused by the validator, not only by `checkPlan`, unless every field it is given to is named as cents or listed by the host in `policy.cents`; it cannot be applied twice. The question's notes no longer count as evidence: the renderer never sees them. A calculation of nothing but state may not use it.

**What loads later (amended 22 Dec 2026).** To make room, this change first moved every control and button into a part that loads as the provider mounts. CI measured what that did: an answer drawn before the part arrived moved 91px, server HTML held only the names, and the first update after arrival rebuilt each control, so a reader typing at that moment lost focus. Now the ordinary controls and the buttons are in the first load, and what moves is what only answers a hand: the slider's glide, rows that change places, the roll of digits. The components that still load later wait in their own shape, drawn with the same classes, and stay one component throughout. A test holds the part back and compares every one at 360 and 1200px. First load: 44.97 KB.

**Charts set it too (22 Dec 2026).** A bar picks its row by `x`, a slice its row by `label`, a line its `y` field. Legend names are toggles in the first load. Presses on the marks, and named buttons over bars for the keyboard, are in a part loaded on demand and laid over the plot, so nothing moves. Where a press would be a guess (a shared or missing name, two lines running together) the mark only follows. A bar chart's legend names series, which the key does not hold, so it is not pressable.

**Angular (closed 24 Dec 2026).** Charts there set the selection too, by the same rules (ADR-051).

## ADR-046 — Variance: where a change is, by a method that adds up · Proposed (22 Dec 2026)

**Context.** The v2 proposal put decision components on a track of their own because each needs a contract first. For a variance waterfall that contract is an attribution method that adds up. The existing `Waterfall` draws changes the host has already worked out, and cannot say where they came from.

**Decision.** `@parergon/core/decide` attributes a change to rows: value after less value before. The parts are the whole change by construction, and are checked against it to one part in 10⁹ of the sizes added up. `Variance`, in a new `decisionSet` in the extras, draws the start, the steps by size, the rest held together with its count, and the end.

**Price and volume.** With both at both ends, a row's change is Δp·v₀ + p₀·Δv + Δp·Δv. The last part belongs to neither, and who gets it is a convention. `joint` names it: half each (the default, as the answer is then the same whichever is counted first), all to price, or on its own. The card says which. A row whose value is over half a percent from price times volume is counted and not split.

**Not known is not 0.** One missing or withheld value removes the start, the end and the total, and leaves the known steps. A row is new or gone only when the data says so. A name in two rows, two currencies, or sums past what a number holds are refused in words. A piped list with something withheld is not worked out, as the pipe may have dropped the row.

**Up is not good.** Direction is told by sign and place. Better and worse are coloured only with `goodWhen`.

**The scale.** Where the steps would be slivers the bars are cut, fade in at the cut, and a note says where they start.

**Limits.** It says where a change is, not what caused it, and the card says so. Mix between products is not separated. Component data is one list; hosts with one per period use `attributeBetween`. Not drawn in Angular.

## ADR-047 — Gated actions: a plan is prepared, read, and only then carried out · Proposed (22 Dec 2026)

**Context.** `confirm` asks a question written in the browser. The record may have changed since it was read, and a lost reply tempts someone to send twice. The v2 proposal asked for a two-phase execute with plan ids, expiry, revalidation and idempotency keys.

**Decision.** The host's `prepare` returns a plan: id, what changes, a fingerprint, and how long it stands. The reader sees it. `execute` carries that id, its fingerprint and one key, and nothing that describes the change. `@parergon/core/gate` is a pure state machine with invariants G1 to G9; `@parergon/react/gate` draws it. Both are separate entries, and the first load is unchanged.

**Rules.** A plan can be approved only after it was reported shown and stayed for 600 ms. A plan that expired or whose fingerprint changed never comes back; a new one is read, and says what is different. A throw or silence is "not known", never "failed", and only the same key may be sent again. A plan with a part the card cannot show is refused. The model names a registered action and points at its input; it writes nothing on the card.

**What this does not promise.** It decides no permission, and a browser can be made to send anything. The server must check, in this order: the key (a known one gets its first answer), permission and whose plan it is, time, and the fingerprint in the same transaction. If time is checked before the key, a repeat of something done is told "expired", and may be done twice.

**Considered.** Checking the fingerprint in the browser just before sending: it leaves a gap, so the server's reply decides, and the page's own fingerprint only drops a plan sooner. Preparing as soon as the card appears: a model could then cause any number of calls. Extending `HostAction`: it would add to the first load.

**Evidence.** A property test walks the machine and a model server through lost, late, repeated and replayed messages, stale presses, edits and reloads. Twelve rules broken on purpose each fail a test.

**Known limits.** Without `storage` a reload forgets an approval that was sent. "Shown" means on the page, not scrolled into view. No Angular card, and no sample in the Studio's gallery yet. No person has tried it, with or without a screen reader.

## ADR-048 — Answers you can change (replaced by ADR-049)

## ADR-049 — What Parergon is, and what it is not · Accepted for the front page, proposed for the scope (23 Dec 2026)

**Context.** The front page of ADR-048 led with a savings calculator and the words "Answers you can change". It never said that Parergon is a React SDK, and the owner and an outside review both read it as a finance tool. The engine had not changed: nearly all of that demo lived in the page.

**Decision.** Parergon turns AI responses into interfaces. It is a React SDK for developers whose AI app gets structured results and has to show them. The front page says so first, then shows four kinds of answer, the layout being picked from data, a follow-up, a refused figure, the cards, and the code. The savings demo is removed.

**The order of what matters.** It looks good without work. It picks a fitting layout from the data and can say why. Figures come from the app. It fits into a chat that already exists.

**Paused until an app outside this repository uses it.** New components and card packs, more of the Angular renderer, new protocols, themes, anything hosted. Fixes to what exists go on.

**Lifted for Angular (24 Dec 2026).** The owner asked for the Angular renderer to be completed without waiting for an outside app. The rest of the pause stands (ADR-051).

**A new feature must answer three questions.** Who needs it, what they do today instead, and why they would switch.

**Not known yet.** Whether developers want this. No app outside this repository uses it, it is not on npm, and it has not been compared with writing the components by hand, the AI SDK or json-render. The first real test is one app with real queries, timed against building the same screen by hand.

## ADR-050 — Descriptions can be worked out from the data · Accepted (23 Dec 2026)

**Context.** Automatic mode needed descriptors written by hand before it drew anything, and a tool's result needed its call id in a path, which is only known at run time. An outside review named both as the first things that would turn a developer away.

**Decision.** `describeData` reads JSON and writes descriptors with fixed rules. `toolDescriptors` finds tool results by tool name. Both are in `@parergon/react/describe`, outside the first load. The front page draws whatever JSON a reader pastes, in the page, with a reason for each part.

**The three questions.** Developers trying Parergon on their own data need it. Today they write descriptors or a component. They would switch because the first result takes one line and can then be corrected.

**Three rules changed.** Rows sorted newest first are drawn oldest first instead of being refused; any other order is still a table. One measure on its own may be charted without a unit, since it cannot clash with itself; several still need one in common. A descriptor may say `whole: false`, so prices are bars and not slices.

**It would rather say less.** It never infers a donut, since nothing in JSON proves that rows are complete and add up; a developer asks for one by writing the descriptor. No unit is guessed from a value. A lower-case currency is ignored, because services that write it that way send cents. Two currencies stay in a table. Fields a chart would drop follow in a table, except a plain `id` and values nested inside a row.

**Corrections.** `describeData` and `toolDescriptors` take fixes by path: a label, a unit, hidden, or kept in a table. They apply before the layout is picked, since a unit decides what may share an axis. Choosing a chart type, colours, axes and expressions were refused, because that would be a second layout language.

**Tidying.** `tidy` is separate from `describeData` because descriptor paths must point at data that exists, and the renderer needs that data too. It converts no value. It refuses to open deeper than four levels, lists with several items in a row, mixed shapes, cells without names unless the app gives them, name collisions, ragged rows, bad column names and oversized lists. 40 response shapes from public API docs are kept as a test (`packages/core/test/corpus-public.ts`).

**Known limits.** It reads English field names. Times written as epoch numbers are shown as numbers. A name can mislead it, so its output is meant to be read and kept.

**Not taken.** The same review advised metric definitions a model cannot rename. It would add a second contract to learn before any app has asked for one.

## ADR-051 — Angular gets what React has, on shared rules · Accepted (24 Dec 2026)

**Context.** ADR-049 paused the Angular renderer until an app outside this repository used it. The owner lifted that for Angular only. It had no automatic mode, which is the main thing Parergon offers, and six types of the catalog showed only their words.

**Decision.** Angular draws the whole built-in catalog, lays data out by itself, and has the entries `describe`, `brand`, `grid`, `viz`, `gate` and `runs`. No component was added that React lacks.

**The gaps closed.** Shared settings (`provideParergon`), brands, motion, streaming plain text, annotations, source lines, components of the app's own, a replacement for Markdown, a component that throws giving way to its sentence, new table rows settling in, `onDiagnostic`, and a chart scale that holds still while a slider moves. Charts set a shared selection.

**What is shared.** Rules and words that touch no page moved to core, and React reads them there: how the grid sorts, filters and says so, what a gate says in each state, prices, brands, source lines, what a run says of its steps, and what the workspace says of a pin. React's first load is unchanged at 44.97 KB. The chart painters need a canvas and core has no DOM types, so Angular keeps a copy that a test holds byte for byte equal to React's.

**How it is held to React.** Tests draw the same input in both and compare elements, attributes and text, at rest and after each step of clicking, typing and dragging. The class names are React's, so one stylesheet serves both.

**Functions as inputs.** `onAsk`, `onPromote` and `onNext` are inputs that take a function. An Angular output cannot tell whether anyone listens, and a button that does nothing must not be drawn.

**Not built.** The cards of `extras` and `packs` (about 6,000 lines of drawing with little to share), the agent cards, the experience layer, and the model prompt. The run and the larger charts therefore move as React's do outside its experience layer.

**Not known.** No app outside this repository uses it. Server rendering has not been tried, and no person has tested it with a screen reader.

## ADR-052 — An app may draw every answer itself · Proposed (24 Dec 2026)

**Context.** A team with a design system has its own metric, table and chart. A brand changes how ours look, not how they behave, so they would have two of everything. Replacing one of ours already worked by writing a whole catalog entry, but it was not documented, and its props were typed by hand. A critical outside review named this the first reason such a team would refuse.

**Decision.** Two ways, both keeping every rule. `replaceComponents` swaps the component of a type and leaves its definition alone. `createAnswer`, in an entry of its own, draws answers with an app's components only. Prop types are worked out from the schemas that check them, so the two cannot disagree.

**Only a table is required.** Automatic layout picks from twelve types. Four hold others and eight show data, and those eight can all be said as rows. So a type that is not connected is shown in the app's table with the same figures. Refusing it would make a team build eight components before the first answer; drawing ours would bring back what they came to avoid. A control or a button has no such stand-in and is refused.

**One engine.** What an answer is at a moment (`answer-state.ts`) no longer lives in the component that draws it, and both ways use it. A test draws the same data both ways and compares the types chosen. Without React, the headless entry with the engine is 24.3 KB compressed, against 44.9 KB for the styled one.

**Found on the way.** A message given data and no words drew nothing. It now draws the data.

**Not built.** Slots inside our components, such as a chart's tooltip alone, and source to copy into an app. Both wait for a team that asks. Angular does not have this yet.

**Not known.** No team outside this repository has tried it, and it has not been run with an existing component library.

## ADR-053 — Three degrees of support, and a freeze · Accepted (24 Dec 2026)

**Context.** There are over a hundred components, four packages and no outside users. Each component owes work at every release: its schema, partial data, streaming, keyboard, phones, themes and docs. The same outside review said that polish was standing in for meeting a developer who might refuse.

**Decision.** Parts are core, optional or examples, and the docs say which. Core is the built-in catalog, automatic layout, the engine, and an app's own components. The extras, the grid, larger charts, runs and gated actions are optional. Business and agent cards are examples. Nothing was deleted.

**Frozen until an outside user asks.** New card types, new frameworks, more of Angular, new motion, and front page redesigns. Fixes go on everywhere.

**Order of work.** An app's own components (ADR-052), server rendering, proof in more than one design system, then a public alpha tried by people who have never seen this repository. MCP Apps comes after that, if teams arrive with servers. Vue, Svelte, web components and React Native wait for demand.

**What would change this.** Three of ten outside teams asking for the same thing on the frozen list.

## ADR-054 — No currency sign on an amount that may be cents · Accepted (24 Dec 2026)

**Context.** A plain chat app returned `{ currency: "USD", amount: 124050 }` in cents, and automatic layout drew $124,050 with no warning. Whole dollars look the same, so no rule about size or round numbers can tell them apart. A figure that is wrong with confidence costs more trust than one with no sign.

**Decision.** A whole number beside a currency code gets no sign. The code is shown as a fact of its own, and `onProblem` says `cents-or-whole` with the path and the currency. A fix with the unit `"USD"` or `"USD/100"` settles it. The app writes that once, in its code; nothing is remembered in the browser.

**What settles it without asking.** One amount with a part of a unit, for every amount that currency covers in the result. A price is no such proof beside amounts that are all whole, because usage is billed at parts of a cent. A name that says it, such as `total_usd` or `amount_cents`. A currency with no smaller unit, such as yen.

**What it costs.** A service that sends whole dollars has to say so once. Several figures whose unit is not known no longer share an axis, so some charts become tables until then.

**Not covered.** A descriptor written by hand is taken at its word. A result that mixes cents and dollars, with a part of a unit in one of them, is still read as whole units.

## ADR-055 — One call from a result to an answer, and no silence · Accepted (24 Dec 2026)

**Context.** An app had to know to call `tidy` before `describeData`, and to give the opened data, not the result, to the renderer. One that did not know got an answer about a GraphQL connection's paging, and nothing about its rows. One date in another format turned a chart into a table, and nothing said why.

**Decision.** `readResult(result)` opens, describes and reports, and returns the data and the descriptors that belong together. `readTools` does it for the tool results in a message. `tidy` and `describeData` stay as they were for whoever wants the steps. Problems come through one `onProblem`, with a path and a reason: a stray date has its row in the path.

**A stray date is not guessed.** "03/04/2026" is two different days to two readers. The table keeps every row, and the developer is told which value it was.

**Checked.** Six results, with each of the 128 ways to connect the seven optional components of `createAnswer`: every value in the result is in the answer, and an empty value stays apart from a zero.

**Why a table.** `reasons` lists where a line or bars were turned away, each with a code. It is written down in the branch that decides, so it cannot disagree with what is drawn, and a fuzz test holds it to that.

**Not built.** An inspector that shows this beside an answer. Names suggested by a model are not taken either: a right figure under a wrong name is still wrong.

## ADR-056 — What goes out in the first alpha · Accepted (24 Dec 2026)

**Context.** Three developers who have never seen this repository will try a public alpha. Whatever is published can be relied on from that day, and most of what is here was built before anyone asked for it.

**Decision.** Three packages go out: core, markdown and react. They carry one version, and each asks for that exact version of the others, so core can change under React without breaking an app. Angular stays in the repository until an Angular team wants to try it: it has no `createAnswer`, and publishing it would promise two renderers at once. (Changed by ADR-058.)

**What is left out.** Entries that hold our own sample data. The manifests stay `private` here, so nothing is published by accident; `scripts/release.mjs` makes the files that are.

**What is promised.** `@parergon/react`, `/headless`, `/describe`, `/brand` and `/styles.css` are primary. The rest may change more between alphas. A snapshot lists every name in every entry, and a change to it goes in the changelog. Core's root still exports many names meant for renderers; they were left, since React needs them and no app is sent there.

**Checked.** The files are installed by name from a registry on this computer, under React 18 and 19 in Vite, and in Next.js 16 with the README's own code. Next.js found two faults that Vite could not: `createAnswer` needs a client file and nothing said so, and `readResult` returned a function, which passed the build and failed in production.

**Not checked.** Any version of Next.js but 16, the Pages Router, and installation from npm itself.

## ADR-057 — A whole answer: the sentence leads, one form for each part · Accepted (24 Dec 2026)

**Context.** We asked ChatGPT twenty ordinary questions and gave Parergon the same content ([what we found](research/chatgpt-layouts.md)). ChatGPT drew no cards. Its answers read well because a sentence that answers comes first, each part of the content is shown once in the form that suits it, and words in a table wrap. Ours had the better figures and the worse order: the words came last, a stranger's facts card came first, the numbers of the steps in a recipe were drawn as bars, and the same rows appeared more than once.

**Decision.** Automatic layout decides a whole answer, not one component at a time:

- **The first paragraph leads**, then what was asked for, then the rest of the words. This reverses "opens with the figures". The paragraph ends at a blank line or at the first line that opens a list, table, code or formula, so none of those is ever cut in two. A rule or a title alone is not a sentence. A text that opens with a list, a table or code has no such paragraph, and follows the data. Data that is all evidence follows all the words.
- **Facts support.** The fields of the thing asked about stand beside the answer from 880px, and after it below that. ChatGPT keeps one narrow column at every width.
- **One form for each part.** Rows compared on several measures, or holding sentences, are one table and no bars. `reasons` says `rows-say-more`. A place in an order, 1 to n, is not a measure. A count of the rows in view is not a figure.
- **What rows share is said once.** Rows together under one day get a heading (`group` on a descriptor, `groupBy` on Table). It is found only where most rows share, each value has one run, and a number counts only under a name such as day or week.
- **Words in a table wrap.** The table no longer runs off the edge to keep a sentence on one line. A last row called Total stands apart.
- **Small things stay small.** One figure is not as wide as the page, and nor is a table of two columns. A table or a list of facts is held narrower only where the gap it leaves looks meant, from about 800px (1120px for a wide one). In a narrower column it fills the width.

**No new component types.** ADR-049 and ADR-053 hold. Grid gained `lead`, and Table gained `groupBy`. What would need a new type is written down in the research as a case, not built.

**What it costs.** An answer that used to open with figures now opens with its first paragraph, in every app on automatic mode. Donuts and sparklines are fetched when first used, as Ranking is, to stay within 45 KB: their place is held at its size, with the names and values readable in it, until they arrive. The names along the axes of line and bar charts come with the same part; the marks, the reading and the data table do not wait for it. While an answer streams, a line is held for its first words, so the figures do not jump down. A last line that could still open a list, a table or code waits below the figures until it is known. Two things can still leave the lead once drawn, as only the line under them says what they are: a title underlined with dashes or equals signs, and a table header with no bar at its edge.

**Composed surfaces are no longer checked twice.** `compose` used to run the registry over its own output in the reader's browser. Property tests hold it to the same rules now, over any data.

**High, low, open and close.** A quote's high is money, and a count of open deals is not (ADR-054). These four are amounts only beside a price in the same object, or for a close that has a part of a unit and no other amount beside it. In every row the low must be lowest and the high highest, one of them must have a part of a unit, and nothing beside them may name weather. A quote in whole units gets no sign, which is the safe side.

**Not covered.** Steps in automatic mode, prose woven between the parts of a mixed answer, and marking what changed after a follow-up. The rules read names in English. A sentence is taken to lead because it is first: a model that opens with "Sure, here you go" has that lead.

## ADR-058 — Angular has what React has, and goes out with it · Accepted (25 Dec 2026)

**Context.** The first people who will try the alpha work in Angular. ADR-056 kept Angular back until such a team existed, and ADR-053 froze more of it until someone asked. The owner has asked for them.

**Decision.** Angular gets the extra, business and agent cards, the model prompt, the event feed, the experience layer and answers drawn by an app's own components. `@parergon/angular` and a new `@parergon/cards` join the first alpha, which is five packages at one version.

**The cards are not written twice.** There are about sixty, some 6,000 lines. `@parergon/cards` bundles the React package's own source with Preact in place of React, and an Angular component draws them. A second copy by hand would have drifted, and each fix would have been made twice. It costs an app that uses them 12 KB for the renderer and its share, and Angular cannot reach inside one: an app that wants a card another way makes its own. The built-in catalog stays native Angular.

**Shared with React.** The prompt, the motion rules and coordinator, and the rules for saying a chart as a table moved to core. React keeps its exports.

**Angular 22.2 or newer.** `@boundary`, which keeps one failed component from taking the answer with it, first exists there. An Angular library also works only in apps of the version it was built with or newer. Angular 21 was considered and dropped: the teams asking are on 22.

**Checked.** Every card in both packages from the Studio's samples, awkward ones included, with its controls used. New apps on 22.2.0 and 22.3.4, from the files that would be published: strict templates, server rendering, and a browser that takes the page over.

Every component and card is also drawn by both packages in a browser, alone, in a grid and in a card, at two widths and in light and dark: 1,386 drawings, each element compared by place, size and look.

**What that found.** Two quick presses could both approve and decline. The server sent Markdown with its asterisks showing. Charts and totals in a grid or a card were spaced differently, because Angular put an element round them that the styles did not expect. All are fixed and tested.

**Not built.** `KeepPlace`: it needs to see the page just before a change, and Angular offers no such moment.

## ADR-059 — A model reads the question, and the engine answers it · Accepted (25 Dec 2026)

**Context.** Parergon could draw what a tool returned and what a model planned. It could not answer "leave out the app" about the answer on the page. A model that works figures out itself has to be sent every row, and one that plans an interface chooses components and not what was asked.

**Decision.** `@parergon/core/ask`. The model writes an ask: a small object that says which figure, by what, over which rows, and between which two times. It holds no figure from the data. The engine checks it, works it out in one fixed order (rows, groups, figures, conditions on figures, order, the first few), writes the sentence and picks the interface with fixed rules.

- **Two checks.** An ask must fit the data, and it must be about what was said: a name of the data left out, a number nobody said, a condition turned round, or a plain field called "net" goes back with the reason. A name nobody said goes back once, and is taken when it is sent again, because it may be another word for what was said.
- **No answer is an answer.** Missing data, two readings, rates added up, balances added over time and mixed currencies stop with a sentence. A row with no figure makes its total unknown and is named. A month that is not over is not compared as a whole one.
- **A follow-up is a change.** The model writes `{"keep":true,"top":10}`, and it is merged by rule, so a condition nobody mentioned cannot be lost. A change in words and a press on the same part give the same ask, and a test holds them to it. With whole asks a small model got 49 of 73 practice follow-ups right; with changes and the checks that came with them, 57.
- **An answer says what it rests on.** What the lookup was called with, rows that did not come, a missing figure under "the highest", and rows that do not say what was left out.
- **What was understood is shown.** Each condition stands above the answer and can be taken away. That, and every step offered, runs in the page with no model.
- **A desk for chats that have tools.** `createDesk` gives a tool's `toModelOutput`, so the model reads fields and not rows, and one more tool that answers. It imports nothing from the AI SDK.
- **React and Angular.** `AskAnswer` and `parergon-ask-answer`, held to the same markup after each press.

**No new components**, as ADR-049 and ADR-053 have it. An answer is a surface like any other.

**Rules alone could not read questions.** A reader made of rules got 6 of 88 right and 4 wrong, so it was taken out. What is left of it, finding names, numbers and times in a question, serves the check.

**What real chats found that our own questions had not.** A small model in the example app named plain sales "net sales", compared a December of one day with whole months, repeated a period on both sides of a comparison, and narrowed an answer to a market nobody had said. Each is now stopped or said, and has a test. One fault was ours: a card said "€4.10 increase" for 4.1%.

**What a stronger model found in the code.** GPT-6.3 Astra was given the source and asked for answers that are sure and wrong. It found eight, all real, among them: a status called "Pending" was taken for a missing value, "12,50" was read as 1250, two codes that differ in a capital were one, and a ranking by percent was told in amounts. Later it found that sums were rounded before they were ranked. Each has a test. Random asks over random data are held to a second, plainer calculation, and so are the claims in the sentence.

**What data at its worst found.** A name such as `[Pay here](https://…)` became a link in the sentence, so a text part can now say that it is plain, and an answer's always does. Order numbers were added up. A rise from 2% to 5% was told as 3%, and is now 3 points.

**What it costs.** 31 KB compressed when this was written for a page that uses it, most of it the reader that `describe` shares. Nothing for a page that does not.

**Not covered.** Joining two lists, statistics, forecasts, and questions in other languages, where the checks catch less.

## ADR-060 — The same ask, answered where the data is · Accepted (26 Dec 2026)

**Context.** ADR-059 needs the rows: on the server to answer, and in the page to change the answer. That ends at some tens of thousands. Real tables are larger, and belong to more than one customer.

**Decision.** `@parergon/core/ask/sql`. An app declares a table, and `openTable` answers asks over it in PostgreSQL or SQLite.

- **The database puts rows together, and nothing else.** It gives counts and sums for each group, and how many rows had no figure. What follows (missing figures, conditions, shares, order, ties, unfinished months, the sentence, the interface) is the code that rows go through, `settle`. There is one set of rules and not two.
- **One statement for an answer.** The whole, its groups and the days there are come back together. With one each, a sale between two of them made a share of 200%.
- **An ask is a question and never a permission.** It holds no SQL. Columns are the declared ones, under names of our own inside the statement, and values are parameters. `only` is the app's, is applied innermost, is copied when the table is opened, and may not be empty. A press in the browser sends its ask to the server, where it is checked like any other.
- **`compile` is a pure function**, so a statement can be read and tested without a database.
- **No joins and no metric definitions.** Teams that have those keep them in dbt, Cube or a view. We answer over what those give, and do not ask for the definitions a second time.

**How it is held to the rows.** Random asks over random tables, with missing dates, names with quotes, room round names, nothing where a figure belongs, and another customer's rows beside them. The answers over the rows, SQLite and PostgreSQL (PGlite) have to be the same. Three of the faults it found were in the code for rows, and not in the statements.

**What Astra found in it.** Given the source, ten faults, three of them about whose rows are shown: SQLite reads `FALSE` as a column when a table has one called so; it gets 42 from the driver as 42.0, which is another customer to a column of text; and an empty `only` was everything. All ten were fixed at the cause, and each has a test.

**Names are compared as text without the room round them**, as they are in rows. An index on a plain name column is then not used for a condition on it. Conditions on days and `only` do use theirs. The right answer comes first.

**Not covered.** Single rows, medians, lengths of time (added later: ADR-063), a question inside a question, and other databases. What someone can work out from the difference between two totals is for the app to prevent, and the docs say so.

## ADR-061 — An app's own words mean what it says · Accepted (26 Dec 2026)

**Context.** "Which customers are active?" has one answer in a company, and a model that does not know it picks a sound one. No check of ours can see that: the fields are there, the names are right, the sum is right. Astra named it as the largest thing missing. It also pointed out that when a doubt is raised and the model sends the same again, that is a repetition and not a second opinion.

**Decision.**

- **`terms`: a word, and what it stands for.** A figure (`of`, `how`), rows that count (`where`), or two or more `readings`. It is written in the parts an ask already has, so there is no second language. ADR-060 said no metric definitions. That stands for a metrics layer: these are words over one list or table, and who has dbt or Cube opens a view of it.
- **The model writes the word and the engine writes the rest.** What it stands for is put in each time an ask is read, over whatever was there, on the server too. An app that has defined nothing accepts no claim to a definition.
- **A word in the question has to be in the ask.** A word whose fields are missing is not answered with another field.
- **Two meanings are the person's to choose.** The model writes the ask with either, and what is shown is a button for each. What was picked holds for the rest of the conversation: a small model wrote the other one right after. Only a press picks. At first the last answer did too, and "for this question, gross sales" made every later "sales" gross; Astra found it.
- **Whether it matters is said before the choice.** Each meaning is worked out, and one sentence says if another thing comes first. With a figure missing nothing is said, as nobody can know.
- **Both can be shown.** `beside` holds the other word's meaning. The model writes its name alone. It has a chip like any part, so it is taken away like one.
- **The answer says what was used**, from the ask and not from the app's description of it. If the two differ, the reader sees what was worked out.
- **A count that left out what was asked is held back.** All 240 orders are no answer to "how many overdue orders", with a remark or without. The reader may ask for the 240. In the two test sets this would have held none of the 26 single counts.
- **Any other doubt that is left is told.** Where the answer itself does not show it, a sentence says what in the question changed nothing.

**What it does not do.** The word is found as it is written, with its plurals and other names. "Customers who bought lately" may or may not be taken for "active customers". And a definition that is wrong is used faithfully.

## ADR-062 — What the closed test found · Accepted (26 Dec 2026)

**Context.** 288 questions nobody here had read were put to the engine once (`tests/ask-exam`). With the small model it gave 126 right answers and 22 wrong ones. The same model writing SQL gave 147 and 34. The bar we had set was 95% of SQL's right answers, which is 140. **It was not met.** Most of what was lost was silence, and most of that had two causes.

**Decision.** Fixed at the cause, each with a test:

- **Results as `columns` with `values` or `data`**, as in one series of InfluxDB or a "split" of pandas, were no table at all. They are read now, with objects inside their cells opened as they are elsewhere. A whole InfluxDB answer, with lists of series inside lists of results, still is none: give it the series.
- **What an app says of a field did not reach the fields inside it.** "`this_month` is March 2025" was given, and the model was shown `this_month.parcels` and told that today is in April. It said that March was missing, and was right to.
- **"The average per depot" was the average of the rows.** `tally: "average"` is what one depot has on average. An ask that could be either is sent back with both ways to write it.
- **A count nobody asked for** is questioned.

**After it**, a review of the new code and a run with a real model found more, and these are fixed the same way:

- **A word is held against a count only when it says what kind of thing**: "overdue" in "overdue orders". "Orders placed" is counted and remarked on. The hold is for every way of counting, not only for one figure.
- **A first place that is shared is said to be shared.** Cut to one, a tie looked like a winner, and two equal meanings looked different.
- **Two meanings go on one scale only when they are of one kind.** A number of buyers and an amount without a currency both have no unit, and are not alike.
- **A model that stops at a defined word is sent back once**, because the reader can press what it means.
- **A month with no year is the last one there was.** Where the data has two, the other is questioned.
- **A unit is not passed to a nested field from one that has exactly that name.**
- **A model that is sent back may not fall silent.** `prepareStep: desk.again` asks for a tool call after an ask that was not taken, and a page says when nothing came. Before, the reader waited for an answer that had ended.
- **What is wrong besides is put right before a choice.** The buttons carry the rest of the ask, so a wrong month would have been in each.
- **Whose average it is** is questioned: "the average order per market" is of orders, and not of markets. An "average" that nothing in the ask stands for is told.

**What this does not show.** The questions are read now, so a better score on them would prove nothing and is not given. Whether these changes help needs questions that are new.

## ADR-063 — Everyday questions, asked of a real model · Accepted (26 Dec 2026)

**Context.** The tests hold asks that somebody wrote down. Twenty questions a shop owner might type, put to a small model over rows and over a database, found faults that a review of the code had not.

**Decision.**

- **An average is of the rows that have a figure.** One row without a rating made "average rating" unknown, the most common fault in 29 questions about tickets, customers and equipment. An average, a median, a highest and a lowest now leave such rows out and say how many: "120 of the 161 tickets have no rating, and are not in this." A total still is not known when a part of it is missing, as a total that is short is wrong and an average of what there is has a plain meaning.
- **What has no date is in no stretch of time.** A customer who never cancelled made "how many cancelled this year" unknown, and was left out of "what percentage cancelled this year". Such a row does not match, and the answer says how many there are.
- **Lengths of time work over a database, and count until today.** `{"minus": ["closed_on", "opened_on"]}` was refused there. `{"minus": ["today", "opened_on"]}` is how old something is, to the day. A time without a zone is read as it is written: it used to take the zone of the machine.
- **"An hour" is 60 on a field in minutes.** No digit stood in the question, so the limit was taken for an invented one and refused.
- **Stock counted twice in a day is not twice the stock.** Over a database the check for this compared days. It compares the moment, as rows do.
- **The share of one thing is of everything there is.** "What share comes from the app" was kept to the app's rows, and came to 100%. A condition on the field that is shared out now says whose share is shown.
- **A stretch that has only begun does not quietly win.** The worst month was the one that was a day old. It is still named, with how far it goes, and so is the lowest that counts in full.
- **A quarter with no year is the last one there was**, as a month is.
- **A defined word can be one side of a ratio.** "Refunds as a share of sales" asks which sales, and both buttons keep the refunds.
- **"What is behind that" is about the change on the page.** An ask that leaves the change out is sent back once.
- **A figure a model put together is told**: "Net sales: amount less refund." The reader sees it nowhere else, and it is where a sound answer to another question hides. A field that is only named otherwise is not told; on the practice set that was half of all answers, and noise.
- **"Best month" is no name for a figure.** The field's own is used.
- **A limit is held to the field's own unit.** "Over 150 euros" could pass as 15,000, in case the field counted cents, on a field that says it is in euros. The answer was "0 orders". What a figure may be multiplied by now follows from the unit.
- **`grain: "weekday"`** puts all Mondays together. "Which day of the week is busiest" had been answered with one day of the year.
- **A number of rows is not called a quantity**: "units sold" was the number of orders.

A third round of the same questions, over rows and over a database, found what no rule was wrong about and what could not be asked at all.

- **`{"met": [conditions]}`** is a figure: 1 for a row that meets them, 0 for one that does not, nothing for one that does not say. Its average is the percentage of rows that do. "What percentage of orders were refunded" had been answered with "3,862 different percentage of orders refundeds" and with "0 is 96.6% of the total". As a figure it goes by market, over time and into SQL with no code of its own there.
- **`"split"`** gives a trend a line for each value of a field, up to six. "Web and app over time" had been one line of both added together, or "from €175,401 in Web to €86,708 in App". Each line is the same trend asked again, so one query for each over a database.
- **A trend goes through time**, and is refused by any other field.
- **The same days of both.** A whole year against the eleven months there are of the next is sent back once, with the days to use.
- **A week that is cut short is said to be**, as a month was. Weeks go by their first day, and that day had been taken for all of the week.
- **How many orders** counts orders, and not the one market they were asked of.

What it costs: `@parergon/react/ask` adds 45 KB compressed to a page, and the docs had said 31, which was true when it was first written. The size check now holds it under 45.

## ADR-064 — A follow-up keeps its thread · Accepted (26 Dec 2026)
**Context.** 40 closed conversations, 159 turns, were put to the small model with the frozen build of ADR-062's test. 11 were right from the first turn to the last. Of the turns lost after a good start, most were not misread questions. The change to the answer took away or kept more than the question said, and nobody noticed.

**Decision.**

- **`drop` takes away what stood there, and not what the same change writes in its place.** `{"drop": ["where"], "where": [February]}` came out with no condition at all. This was a fault of ours.
- **The model is asked once** when a change leaves the answer as it was; drops every condition of several while the question does not say "all"; keeps "those" by finding a new top three; or puts "over 500" on single rows where the page shows sums. It may stand by what it wrote. None of these is changed for it, since each can be meant.
- **Naming the things the last answer listed is no invention.** "Those same three" used to draw "nobody has said Grill".
- **"Is one of nothing" is a condition nobody finished**, and goes back. It found no rows.
- **There are no 526.76 cents.** "Just those over 526.76" on a field in hundredths was held to 526.76 of them, and every row passed. A figure with a fraction is only taken times a hundred there, and a whole one is asked about unless the question says cents.
- **Back in is with the others**: the model is asked once when what was left out is still out, or is all that is left. So it is when only rows without the figure are kept.
- **Clicks add up over two currencies.** Any figure beside a currency was taken for money. One whose name or unit says it is a number of things is not. All others still are, so that an unknown name is refused and not added up.
- **A button that compares keeps the date that was asked about**, "overdue" is not explained by a market that was found, from 10% to an unknown figure is not "nothing changed", and another winner is not claimed while a figure is missing. A review by another model found these four, and its rows are the tests.

**Not shown.** Whether this makes conversations better on questions nobody here has seen. The 40 are used up, and a score on them is no result.

## ADR-065 — The sentence above an answer can be changed · Accepted (26 Dec 2026)
**Context.** A strong model that reads a small result needs no help to answer it (`tests/ask-exam`). What it does not give is an answer that somebody can change without asking again. Until now a reader could take a condition away or press one of up to four suggestions. Changing the figure, the grouping or the month was there only when it happened to be suggested.

**Decision.**

- **Figure, grouping and time are lists above every answer.** Each way is a whole ask made by `editAsk`, the same function that applies a typed follow-up, so a press and a sentence cannot drift apart. The tests press through a report of four changes, work every figure out without the engine, and hold the last one to its typed twin.
- **Only what has an answer is offered**, by trying it, up to 5,000 rows. Over a database none is tried. There, the tests hold every way to the answer the rows give.
- **What one press cannot change is no list.** Ten days are no month, and stay a part to take away. A limit on net sales is no limit on gross sales, so with one there the figure has no list.
- **One press changes one thing.** A way that would lose a part the reader sees, such as a limit or "highest 3", is not offered while that part is there. Another month keeps the day that was left out, typed or pressed. Two dates that are both held to a time have no list, since neither is "the" time.
- **What does not add up is known however its name is written.** The words of a field are shortened before they are looked up, and the list held some of them whole, so "score", "temperature" and "market share" were added up. A price is of one piece when its name says so or a quantity stands beside it. "Shares" of a post and active minutes are counts.
- **What is kept by the month is not said by the week**, whoever asks for it. It put all of January in the week of its first day. A review by another model found this and three of the losses above, and its rows are the tests.
- **The browser's own `select`** lies over the words. It brings the keyboard, a phone's picker and the screen reader with it. Where the browser lets a page draw the open list, ours is round.
- **"By market" is no suggestion any more**, as it stands above the answer. A line for each market still is.

What it costs: 1.9 KB compressed. The limit goes from 45 to 47 KB, on purpose and for this only.

**Not shown.** That anybody finds it or is faster with it. That decides whether it stays the main idea.

## ADR-066 — One component takes the chat, and packing is one command — Accepted (26 Dec 2026)
**Context.** An agent that had never seen Parergon added it to a small AI SDK chat, with the public guide and nothing else. It got there, and wrote down where it stopped: no way to install outside our repository, about fifteen lines of plumbing on the page, an answer one letter wide in a bubble that fits its text, and a dark card on a light page. An agent is not a developer. It is a cheap way to find what would stop one.

**Decision.**
- **`AskPart` takes a part and what `useChat()` gave back.** It finds the rows, writes what an answer was changed to back into the messages, and says so when no answer came. Angular has `<parergon-ask-part>`. `AskAnswer` stays for apps that keep their messages elsewhere.
- **`createDesk({ messages })`** reads the questions itself.
- **`pnpm packs react`** builds, packs and prints the line that installs. It goes away when the packages are on npm.
- **An answer has a natural width of 640 px** and gives way to less. `ParergonMessage` by itself still has none, so a bubble round it needs a width.
- The guide starts from a chat somebody has, and not from one of ours.

What it costs: 0.3 KB compressed on the page, in place of what each app wrote. The limit is 47.5 KB.

**Not done.** A hand-over in which a strong model answers first and Parergon makes that answer editable waits until a developer asks for it.

## ADR-067 — The order of the fields decides nothing — Accepted (26 Dec 2026)
**Context.** Another model ran the lists above an answer over orders with a day they were placed and a day they were paid. "Mar 2026" gave 150 or 950 for the same rows, by which of the two fields came first in the JSON, under the same words. A backend that writes its fields in another order would have changed a report and nothing on the page would have said so. The same guess stood in seven places: the lists, the buttons, comparisons, the note on a month that is only partly there, and both engines.

**Decision.** Two controls with the same words never stand for two calculations.
- **Where rows have more than one date, the one that is meant is said**: "placed Mar 2026", "by month (paid)", "Paid (by date paid)". With one date there is nothing to mix up, and nothing is added.
- **The same goes for a name that stands in two fields**: "billed to UK only", where goods are also sent to the UK. Two dates whose short names are alike, `paid_at` and `paid_on`, keep their whole names. A second review by the same model found these.
- **With no date settled, the list offers each** under its own name.
- **A comparison of two stretches without a date is sent back** to the model, which has to name one. It was a doubt before, and went by the first field when the model said the same again.
- **What needs a date and was given none** (a stock that is not added up over time) goes by names and never by place.
- **The test turns the fields round** and presses every way two deep. The same words must give the same answer. It found the partly-there month by itself.

What it costs: 0.5 KB compressed. The limit goes from 47.5 to 47.75 KB, for this only.

**Not shown.** That a model picks the date somebody meant. It is now on the page, where they can see it.

## ADR-068 — Search engines are offered the pages somebody wrote — Accepted (26 Dec 2026)
**Context.** Google ran five spam updates and four core updates between March and December 2026. Its policy names many pages made without adding value, whatever made them, and practitioners report whole sites cut down to their front page: mostly young or little-known sites with many pages from one template. Our site map had 155 addresses, and 116 of them were the pages of single components, made from their definitions. Up to two thirds of the text of one stood on another. On 26 December Google listed none of our pages, so nothing was lost and there was nothing to recover.

**Decision.**
- **The page of a single component asks not to be listed** (`noindex, follow`) and is not in the site map. Its Markdown copy says the same in a header. `/docs/components/`, which shows them all, is listed.
- **Nothing changes for a reader or a coding agent.** The pages stay, with their links, the search in the docs, `llms.txt` and `components.json`. robots.txt lets everybody in, which a crawler needs to see the request.
- **No page is made for a search term.** Google says llms.txt, special markup and text written for models do nothing for it. We keep ours for coding agents.

**When to look again.** When Search Console shows the written pages listed. Then a component whose page has a guide of its own can be let in, one at a time.

**Not shown.** That these pages would have done harm. Component pages are ordinary in docs, and Google does not say where its line is. This is the careful choice for a site with no standing yet.
