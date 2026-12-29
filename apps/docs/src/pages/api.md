Everything here comes from `@parergon/react` unless it says otherwise. Types are included.

## ParergonProvider

Wraps the part of your app that shows answers. Every prop is optional.

| Prop | Type | Default |
|---|---|---|
| `registry` | `Catalog`: the components an answer may use | `defaultCatalog` |
| `actions` | `{ [name]: HostAction }` | None |
| `theme` | `"light" \| "dark" \| "system"` | `"system"` |
| `brand` | `Brand` | The default look |
| `motion` | `"auto" \| "none"` | `"auto"` |
| `url` | `UrlPolicy`: which links and images are allowed | `https`, `http` and `mailto` links |
| `markdown` | A Markdown component of your own | The built-in one, loaded when needed |
| `cents` | Fields of your data that hold money in cents, when their names do not say so | None |
| `onDiagnostic` | `(d: Diagnostic) => void` | None |

## ParergonMessage

Draws one answer. Give it `message`, or `store` with `messageId`.

| Prop | What it is |
|---|---|
| `message` | A Markdown string, or a whole message |
| `store`, `messageId` | A message being streamed |
| `data` | Your data. It wins over data in the message or the stream |
| `annotations` | Pointers marked `"loading"` or `"suppressed"` |
| `descriptors` | What the data is, for automatic mode and sources |
| `mode` | `"auto"`, `"planned"` or `"markdown"` |
| `streaming` | For a string: more is coming |
| `onChange` | What the reader changed in the answer, each time they do. `changesForModel(changes, { includeFigures })` puts it in words. [Follow-up questions](/follow-ups) |
| `onDiagnostic` | Problems in this message |
| `className`, `id` | A class for its outer element, and a name for a string message |

## createEngineStore

```ts
const store = createEngineStore({ registry, policy: { actions: ["change_plan"] } });
```

| Method | What it does |
|---|---|
| `dispatch(events)` | Takes one event or several. Accepts anything; refuses what is not valid |
| `setMessage(message)` | Puts in a whole message |
| `setData(id, data, annotations?)` | Replaces a message's data |
| `revise(id, revision)` | Changes a plan, also after the answer has ended |
| `resync(message, nextSeq)` | Starts again after lost events |
| `setLocalState(id, surface, key, value)` | Sets a control's choice from your code |
| `getMessage(id)`, `remove(id)`, `subscribe(fn)` | Read, remove, listen |
| `getVersion(id?)` | A number that changes with that message, or with any message if no id is given. For `useSyncExternalStore` |
| `getDiagnostics(id)` | What was refused in a message, the last 100 |
| `getLog()` | Every event and data change so far, for a replay. Empty unless you pass `record: true` |

The store belongs to no framework. It comes from `@parergon/react` or `@parergon/angular`, and is made in `@parergon/core`, which has no dependencies.

## Catalog helpers

| Name | What it does |
|---|---|
| `defaultCatalog` | The {{count}} built-in components |
| `defineComponent({ definition, component, fallbackText })` | Types one of your own |
| `replaceComponents(catalog, components)` | Draws some types with [your own components](/your-design-system) |
| `registryFromCatalog(catalog)` | The registry a store needs |
| `s` | A small schema builder |
| `describeSchema(schema)` | Reads a schema made with `s` |

## Brand helpers

From `@parergon/react/brand`: `brands` has Gallery, Harbor, Ember and Graphite, `checkBrand(brand)` lists what is hard to read, and `contrast(a, b)` gives the ratio of two hex colours.

## Extras

`extraCatalog`, from `@parergon/react/extras`, adds {{extras}} components that load only if you import them: [Total](/components/total), a sum your reader can take apart, [Statement](/components/statement), a sentence whose figures are pointers and say where they came from, [Verdict](/components/verdict), a label the data has to earn, and sets for charts, comparing, planning, insight, analysis and decisions.

```ts
import { extraCatalog } from "@parergon/react/extras";
import "@parergon/react/extras.css";
const catalog = { ...defaultCatalog, ...extraCatalog };
```

The sets can be taken one at a time: `chartSet`, `compareSet`, `planSet`, `insightSet` and `workSet`, whose [Derived](/components/derived) works one figure out from two and whose [Groups](/components/groups) totals, averages or counts rows by a field.

### Analysis

`analysisSet` is for questions whose honest answer is often "not enough to say". Each names fields, does its own sums from your rows, and shows them under "How this is worked out".

| Component | Answers | Says so when |
|---|---|---|
| [Histogram](/components/histogram) | Where do most of these lie? | there are under 20 values, or some lie far out |
| [BoxPlot](/components/boxplot) | How does this spread in each group? | a group has too few for a box, and shows its values instead |
| [Retention](/components/retention) | Do people stay? | a group has no count for its start, so no share can be worked out |
| [ControlChart](/components/controlchart) | Is this behaving as usual? | there are under 20 points, so "usual" is not known |
| [Projection](/components/projection) | What is expected, and how sure is it? | the forecast came without a range, or without how often it should hold |
| [Pareto](/components/pareto) | Which few make up most of it? | no few do |
| [Sensitivity](/components/sensitivity) | Which guess matters most? | the bars could be mistaken for parts of a sum |
| [Experiment](/components/experiment) | Did the change work? | it is too early, or the gap could be luck |
| [BreakEven](/components/breakeven) | How many must be sold? | no number is enough |
| [WhatIf](/components/whatif) | What would it take? | a figure is missing, so nothing can be moved |

A forecast is yours: `Projection` draws one and never makes one.

### Decisions

`decisionSet` has one component so far. [Variance](/components/variance) explains why a total moved between two periods, or from plan to actual: the start, what each row added or took away, and the end.

- **It adds up.** Each row's part is its value after, less its value before, so the parts are the whole change. The sum is checked before anything is drawn.
- **Price and volume.** Name the four fields that hold them and the change is split again. The part the two made by changing together belongs to neither: `joint` shares it (`"split"`), gives it to price (`"price"`) or shows it on its own (`"separate"`), and the card says which.
- **New and gone.** `status` names a field that holds `"new"` or `"gone"`. A missing value alone is not taken to mean either.
- **Not known is not 0.** With a value missing or withheld, the rows that are known are shown, and the start, end and total are not.
- **Refused, in words.** A name in two rows, or rows in more than one currency.
- **Up is not good.** Steps are coloured as better or worse only with `goodWhen`.

The sums are in `@parergon/react/decide`, with no framework: `attribute(rows, fields, options)` for rows that hold both ends, `attributeBetween(before, after, fields)` for a list from each period, `partsOf(effects)` for the change by price, volume, new and gone, and `rank(drivers, most)` for the largest and what the rest come to.

```ts
import { attributeBetween } from "@parergon/react/decide";

const result = attributeBetween(q1, q2, { key: "product", value: "revenue", price: "price", volume: "units" });
if (!result.ok) console.log(result.reason); // "duplicate-keys", "mixed-units", …
else if (result.complete) console.log(result.change, result.effects);
```

## Business cards

From `@parergon/react/packs`, with `@parergon/react/packs.css`. The [guide](/business-cards) shows them at work.

| Name | What it does |
|---|---|
| `packs` | {{packs}} catalogs, one for each kind of business |
| `businessCatalog` | All {{cards}} business cards in one catalog |
| `designCatalog` | [Design](/components/design), a card the model lays out from approved parts |
| `suggest(data, catalog, limit)` | Finished cards for the data there is, best first |
| `compose(id, chosen)` | One surface from the suggestions you chose |

## Agent cards

From `@parergon/react/agents`, with `@parergon/react/agents.css` after `extras.css` and `packs.css`. The [guide](/agent-cards) shows them at work.

| Name | What it does |
|---|---|
| `agentPacks` | Six catalogs: research, work, approvals, automations, memory and files |
| `researchPack`, `workPack`, `approvalPack`, `automationPack`, `memoryPack`, `filePack` | The same, one by one, so the others stay out of your bundle |
| `agentCatalog` | All {{agents}} agent cards in one catalog |

## Gated actions

From `@parergon/react/gate`, with `@parergon/react/gate.css` after `extras.css`, `packs.css` and `agents.css`. The [guide](/gated-actions) shows them at work.

| Name | What it does |
|---|---|
| `GateProvider` | Registers gated actions: `actions`, `storage`, `onProblem` |
| `gateCatalog(actions)` | `GatedAction` for an answer. A model may use the names given and no others |
| `GatedAction` | The same card for your own page: `action`, `input`, `scope` |
| `browserGate(host, settings)`, `useGate(gate)`, `GateCard` | One gate by itself: to run, to read, to draw |

`@parergon/core/gate` has the rules without React: `reduceGate`, `createGate`, `parsePlan`, `saveGate` and `restoreGate`.

## Prompt

From `@parergon/react/prompt`. The [guide](/models-and-agents) shows how they fit together.

| Name | What it does |
|---|---|
| `promptFor(catalog, options)` | How to answer and with what, as a system prompt. Options: `actions`, `policy`, `about` |
| `questionFor({ question, data, today, words, notes, suggestions })` | The question, with the data described by name and kind |
| `shapeOf(data)` | That description alone |
| `readPlan(reply, surfaceId)` | `{ ok: true, text, surface }`, or `{ ok: false, problem }` |
| `checkPlan(surface, catalog, { data, annotations, policy, words })` | What is wrong with a surface, a line for each thing. Empty when nothing is |
| `retryFor(problems)` | Asks the model to put them right |
| `answerWith(say, { rules, question, check, reader, within, surfaceId })` | All of it, with a model call you give it: asks, sends a wrong plan back once, and has a right one read again. `{ ok: true, text, surface, reading, steps }`, or `{ ok: false, problems, steps }` |
| `READER`, `faultsIn(reply)`, `objectionFor(faults)` | What the second reader is told, what it found, and how that is put to the writer, for a loop of your own |

## Units

A `unit` is a currency code, `"%"`, or any word, which is written after the figure. Two more say how a figure is stored:

| Unit | The data has | The reader sees |
|---|---|---|
| `"USD/100"` | `1250` | $12.50 |
| `"/100"` | `1250`, with the currency in a column of its own | 12.5 |
| `"ratio"` | `0.9` | 90% |
| `"plain"` | `1987` | 1987, never 1,987 |
| `"epoch"` | `1893456000` | Jan 1, 2030, 00:00 UTC |

The model writes the unit, so one ending in `/100` is refused unless the field says it is in cents: by its name (`total_cents`, `totalCents`) or because you list it: `cents={["amount"]}` on the provider, or the `cents` input in Angular. Give a store, `promptFor` and `checkPlan` the same list as `policy: { cents: ["amount"] }`.

## Styles

Import `@parergon/react/styles.css` once. Without it, answers are drawn unstyled: raw text, with charts as large as the page.

## Server rendering

Pages drawn on a server need the Markdown component up front:

```tsx
import { Markdown } from "@parergon/react/markdown";

<ParergonProvider markdown={Markdown}>…</ParergonProvider>;
```

These docs are drawn that way: each example is in the HTML before any script runs. Maths is the exception: it appears as its source until the page's script runs.

## Descriptions

From `@parergon/react/describe`, so apps that do not use them do not load them:

| Name | What it does |
|---|---|
| `describeData(data, fixes?, onProblem?)` | Descriptors worked out from the data, for automatic mode, with your [corrections](/automatic#correct-what-it-guessed) |
| `readResult(result, { fixes?, columns?, onProblem? })` | `{ data, descriptors, reasons }`: `tidy` and `describeData` in one call. Draw from its `data`. It is plain data, so a server component can pass it to a client one |
| `readTools(message, tools, onProblem?)` | `{ message, descriptors }`: the same for the results of the tools you name |
| `tidy(result, columns?)` | `{ data, sourceOf, issues }`: [values inside each row](/automatic#values-inside-each-row) made into columns |
| `toolDescriptors(message, tools, onProblem?)` | Descriptors for each tool's results, by tool name. `tools` maps a name to its descriptors, to fixes, or to `"auto"`. `onProblem(problem, toolName)` hears what `describeData` would report |

| Type | What it is |
|---|---|
| `Fix` | `false`, or `{ label?, unit?: string \| null, table?: true }` |
| `Fixes` | A `Fix` for each path, with `*` for every row |
| `FixProblem` | `{ path, reason, currency? }`, where `reason` is `"nothing-there"`, `"not-a-number"`, `"mixed-currencies"`, `"cents-or-whole"`, `"not-a-date"`, `"nested-rows"`, `"not-shown"` or, from `ToolAnswer` only, `"no-amounts"`. `currency` comes with `"cents-or-whole"` |
| `Reason` | `{ path, not: "line" \| "bars", because }`: [why rows are a table](/automatic#why-is-this-a-table) |
| `Problem` | A `FixProblem` or a `TidyIssue`, as `readResult` and `readTools` report them |
| `Tidied` | `{ data: unknown, sourceOf(path), issues: readonly TidyIssue[] }`. `sourceOf` returns a `Source` or `undefined` |
| `Source` | `{ path, from: "value" \| "key" }`, a place in `result` |
| `TidyIssue` | `{ path, reason }`, where `reason` is `"collision"`, `"mixed-shapes"`, `"too-deep"`, `"too-large"`, `"uneven-rows"`, `"bad-headers"`, `"a-list"` or `"no-names"` |
| `ColumnNames` | Names for the cells of lists that have none, by path |

A descriptor's `fields` says the same about single fields of a row or a record, by name: `{ label?, unit? }`, or `false` to leave one out.

## Adapters

From `@parergon/react/adapters`, or `@parergon/angular/adapters`: `fromUIMessage` for the AI SDK, `fromA2UI` and `createA2UISession` for A2UI, and `fromAGUI` and `createAGUISession` for AG-UI. They are separate, so apps that do not use them do not load them.
