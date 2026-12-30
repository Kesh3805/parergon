# Decisions

Why things are as they are, and what was tried and dropped. Each file is one decision: what the problem was, what was decided, what it costs and what is not known. Accepted decisions are in force. A number is never used again.

If you want to add a component, a framework or a theme, read [53](053-support-and-freeze.md) first: some things are closed for now.

| | Decision |
|---|---|
| 1 | [Workspace and TypeScript conventions](001-workspace-conventions.md) |
| 2 | [Few packages, subpath exports](002-few-packages.md) |
| 3 | [Core has zero runtime dependencies](003-core-no-dependencies.md) |
| 4 | [Standard Schema for component props; hand-written guards for the protocol](004-standard-schema.md) |
| 5 | [Flat node map, strict tree](005-flat-node-map.md) |
| 6 | [Typed node operations for surfaces; RFC 6902 subset for data](006-patch-operations.md) |
| 7 | [Pure reducer + thin store](007-pure-reducer.md) |
| 8 | [Commit validation + resolved frames](008-commit-validation.md) |
| 9 | [Value states via annotations](009-value-states.md) |
| 10 | [Duplicate detection by canonical fingerprint window](010-duplicate-events.md) |
| 11 | [Finality and host revision](011-finality-and-revision.md) |
| 12 | [Build with `tsc` until bundling is needed](012-build-with-tsc.md) |
| 13 | [Charts: first-party SVG](013-first-party-charts.md) |
| 14 | [Rust/WASM](014-rust-wasm.md) | Deferred |
| 15 | [Atomic data + surface batches](015-atomic-batches.md) |
| 16 | [Error isolation in non-streaming input](016-error-isolation.md) |
| 17 | [Withheld values, reused frames and refusals that are said](017-withheld-values.md) |
| 18 | [One visual world for both sites, and a `Gallery` preset](018-one-look.md) |
| 19 | [Arrival motion belongs to the SDK](019-arrival-motion.md) |
| 20 | [A2UI 1.0 comes in through an adapter that keeps the trust line](020-a2ui-adapter.md) |
| 21 | [Soft nested panels, and motion that answers events](021-panels-and-motion.md) |
| 22 | [One card, one story, and sources in the host's words](022-one-card-one-story.md) |
| 23 | [Controls with a feel, seven more components, and docs that run](023-controls-and-docs.md) |
| 24 | [Less work per update, and shadows Safari can draw](024-less-work-per-update.md) |
| 25 | [What trying to break it changed](025-attempts-to-break-it.md) |
| 26 | [A total that comes apart, outside the default catalog](026-total.md) |
| 27 | [Labels that are earned, and figures you can question](027-verdict-and-statement.md) |
| 28 | [Cards for a business, found by name and filled from one path](028-business-cards.md) |
| 29 | [A model may design a card, from parts that are ours](029-designed-cards.md) |
| 30 | [A landing page at the root](030-landing-page.md) |
| 31 | [The prompt is written from the catalog](031-prompt-from-catalog.md) |
| 32 | [Sums between figures are components, and a checker reads meaning](032-derived-and-groups.md) |
| 33 | [Analysis components say what the data cannot carry, and every state has a picture](033-analysis-components.md) |
| 34 | [The site moves to a Worker, and the Studio can ask a model](034-worker-and-live-model.md) |
| 35 | [A figure must cover what it says, and fixed questions test it](035-checks-on-meaning.md) |
| 36 | [Other layouts for one answer, and a trial of which people read best](036-layout-trials.md) |
| 37 | [An answer is read again by a model that did not write it](037-second-reader.md) |
| 38 | [Cards for an agent at work, outside the default catalog](038-agent-cards.md) |
| 39 | [Runs: places held for artifacts, every attempt kept, snapshots that are checked again](039-runs.md) |
| 40 | [Charts: one checked description, any painter, a table for every chart](040-larger-charts.md) |
| 41 | [The workspace: column tables, a grid that shows a window, and Brush-to-Ask](041-grid-and-workspace.md) |
| 42 | [The experience layer: the host sets the feel, Parergon keeps the meaning](042-experience-layer.md) |
| 43 | [The dock and the drawer: artifacts kept beside the conversation](043-dock-and-drawer.md) |
| 44 | [Angular: a second renderer on shared definitions](044-angular-renderer.md) |
| 45 | [Linked calculations and shared selection](045-linked-calculations.md) |
| 46 | [Variance: where a change is, by a method that adds up](046-variance.md) |
| 47 | [Gated actions: a plan is prepared, read, and only then carried out](047-gated-actions.md) |
| 49 | [What Parergon is, and what it is not](049-what-parergon-is.md) |
| 50 | [Descriptions can be worked out from the data](050-describe-data.md) |
| 51 | [Angular gets what React has, on shared rules](051-angular-parity.md) |
| 52 | [An app may draw every answer itself](052-your-own-components.md) |
| 53 | [Three degrees of support, and a freeze](053-support-and-freeze.md) |
| 54 | [No currency sign on an amount that may be cents](054-cents-or-whole.md) |
| 55 | [One call from a result to an answer, and no silence](055-read-result.md) |
| 56 | [What goes out in the first alpha](056-first-alpha.md) |
| 57 | [A whole answer: the sentence leads, one form for each part](057-whole-answer-layout.md) |
| 58 | [Angular has what React has, and goes out with it](058-angular-in-the-alpha.md) |
| 59 | [A model reads the question, and the engine answers it](059-ask.md) |
| 60 | [The same ask, answered where the data is](060-ask-in-sql.md) |
| 61 | [An app's own words mean what it says](061-terms.md) |
| 62 | [What the closed test found](062-closed-test-fixes.md) |
| 63 | [Everyday questions, asked of a real model](063-everyday-questions.md) |
| 64 | [A follow-up keeps its thread](064-follow-ups.md) |
| 65 | [The sentence above an answer can be changed](065-editable-sentence.md) |
| 66 | [One component takes the chat, and packing is one command](066-ask-part-and-packs.md) |
| 67 | [The order of the fields decides nothing](067-more-than-one-date.md) |
| 68 | [Search engines are offered the pages somebody wrote](068-search-engines.md) |
| 69 | [One line for one tool result, and a skill that puts it in](069-tool-answer.md) |
| 70 | [Answers that fit where they stand](070-answers-that-fit.md) |
| 72 | [Nothing an answer said is lost, and the model hears what was changed](072-nothing-lost.md) |
| 73 | [A second look at lost words, MCP results read in one place, and KeepPlace in Angular](073-mcp-and-keep-place.md) |
| 74 | [A link to a heading of the answer leads there](074-places-in-an-answer.md) |

Missing numbers: 48 was replaced by [49](049-what-parergon-is.md). 71 is not published.
