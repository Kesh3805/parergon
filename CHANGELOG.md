# Changelog

Nothing has been published to npm yet. Until it is, this lists what changed on `main`.

## Unreleased

### Angular

- **Every card, in Angular.** `@parergon/angular` has `extras`, `packs` and `agents`, drawn from the same source as React's (`@parergon/cards`, new). It also has `prompt`, `feed`, `experience` and `headless` (ADR-058).
- `ownCatalog` draws answers with your components only, and `replaceComponents` swaps one of ours for yours.
- Charts, rankings and totals in a grid or a card are spaced as in React.
- Markdown is formatted on the server, and stays so while the browser takes the page over.
- It needs Angular 22.2 or newer. Older 22 versions lack `@boundary`, and the build failed on them.
- An answer can be sent to an approval once, however fast a second press follows.

### Changed

- Spacing inside answers and cards comes from eleven sizes, where there were more than forty, and corners from ten. Most cards are a few pixels taller or shorter. A test keeps it so.
- Scrollbars inside answers, grids and the workspace are one quiet thumb that stays out of round corners. On Windows some had the system's arrows.
- A grid's columns are as wide as what is in them, an edge fades where there are more, and a short table is no taller than its rows. A selection is kept when the rows are sorted or filtered.
- **Every value in a result is shown, or reported** as `not-shown`. Lists of plain values, records inside rows and empty results used to be left out without a word. A random test over 2,000 shapes of result holds it.
- **Rows inside rows are a table with headings.** Orders and their lines, or shifts and their machines, are one row for each inner row, and what belongs to the outer one, such as its total, is said once over them. `fields` in a descriptor and `columns` of a `Table` take `group: true` for it.
- The size check measures what an app ships for `ParergonProvider` and `ParergonMessage`, 38.7 KB, as it always said. It used to count every export, which has a limit of its own now, 46 KB.
- `readResult` reads records kept under their ids, such as `{ "u1": {...}, "u2": {...}, "u3": {...} }`, as rows. A moment in seconds or milliseconds is written as a date, and a fix can ask for it with the unit `epoch`. A result can have 24 parts, and could have 12.
- **Rows in different currencies keep their currency column.** It was dropped, which left amounts nobody could tell apart.
- **A figure is written with every decimal it came with.** `0.9987` was "1", a rate of `1.27346` was "1.27" and a latitude lost its last five digits. Only one of twelve digits or more, as 14 / 3 has, is cut.
- **A whole number gets a comma only where it has a unit.** Port 5060 was "5,060" and cost centre 4410 "4,410". No name tells them from amounts for certain. `unit: null` in a fix brings the comma back.
- **No result is blank.** `"Done"`, `null`, an empty list and a list of anything drew nothing and said nothing. They are shown as they came, and one that is too large to be is reported as `not-shown`.
- **A result that is a part says so.** Ten rows with `"total": 47` or `hasNextPage: true` show that there are more.
- **Bars are not drawn over rows that say three or more other things.** A list of repairs is looked up, not compared by cost.
- Dates and figures sent as separate lists, as weather services do, are read as rows by `readResult`.
- **Automatic mode lays out a whole answer** (ADR-057). The first paragraph of the text leads, then the figures, then the rest of the words. It used to be all the words last. Facts about the answer stand beside it on a wide screen, and two small tables share a row.
- Rows compared on several measures, or holding sentences, are one table, without bars of one measure above it. Numbered steps are never drawn as bars. `reasons` says `rows-say-more`.
- Tables wrap sentences where they used to run off the edge, set a last row called "Total" apart, and are only as wide as they need to be. A single figure is no longer as wide as the page.
- A table, a chart or a list of facts on its own fills a column up to about 800px wide (1120px for a wide one). It used to stop a little short of what was around it.
- `2026-12` under a name that says month is "Dec 2026" in tables and facts, as it is in a chart.
- A unit at the end of a field's name is shown with the value in facts too, and in every column of a table: `storage_gb` is "Storage, 50 GB". `kb`, `mb`, `gb` and `tb` are new. `price_per_gb` stays money.
- A record leaves out its currency where every amount in it carries the sign, as rows did.
- A count that only says how many rows are shown is left out, and so is an "Evidence" heading over a single table.
- `DonutChart` and `Sparkline` are fetched when first used, as `Ranking` is. Their place is held at its size. The names along the axes of a line or bar chart are fetched too: the marks, the reading and the data table are there from the start, and nothing moves.
- `budgets.maxDepth` for `compose` is 6 by default, and was 4.
- Short field names are spelled out when Parergon reads the data: `cust_nm` is "Customer name" and `due_dt` is "Due date". A short form with more than one reading stays as it is, and two columns never end up with one name.
- Lists, headings, links and dividers in an answer keep their looks beside a page reset such as Tailwind's. [How to use Tailwind 4 and 3](https://parergon.ostriumlabs.org/docs/theming/).
- A date with a time is written as people read it, in tables, facts and labels: `2026-12-20T23:30:00Z` is "Dec 20, 2026, 23:30 UTC". The zone, seconds and parts of a second are kept as they came.
- `readResult` and `readTools` return plain data. `sourceOf` is gone from both, because a function cannot go from a server component to a client one, and the page failed in production after a build that passed. `tidy(result, columns).sourceOf(path)` still says where a value was.
- Whole amounts beside a currency code get no currency sign until something shows they are not cents. `124050` beside `"USD"` was drawn as $124,050, which is a hundred times too much when a service sends cents. `onProblem` now asks with `cents-or-whole`, and `toolDescriptors` has an `onProblem` too. To settle it, give the unit as `"USD"` or `"USD/100"`.
- `high`, `low`, `open` and `close` get a currency sign only beside a price of the same thing, as in a stock quote. Open and closed tickets, high and low priority, and a day's high and low temperature get none.

### Added

- **A grid that stays with its reader.** `ParergonGrid` forgot the selection at every new row. With `rowId`, what is selected, open, focused and scrolled to follows the record. New with it: `checkboxes`, `details` for rows that open, `search`, `words` for cells with no figure, `summary` for totals of what is shown, `labels`, and `height="all"`.
- `workOut` gives a total with how it came about, and `groupRows` the rows for each part of a chart.
- `KeepPlace` holds the page still for a reader while what is above them changes.
- `@parergon/react/feed` and `@parergon/core/feed` apply an app's own events once and in order, however they arrive.
- `group` on a descriptor and `groupBy` on `Table`: a value that rows next to each other share, such as a day, is a heading over them. `describeData` finds it. `lead` on `Grid`: the first child takes most of the width, and the second stands beside it.
- `leadOf` and `placeSurface` in `@parergon/core`: where the figures go among the words of a message. No list, table, code or formula is cut in two. While text arrives, `leadOf(text, true)` holds back a last line that could still become one.
- `examples/layouts`: twenty ordinary questions, each answer before and after, at three widths, light and dark. [What was learned](docs/research/chatgpt-layouts.md).
- `node scripts/release.mjs <folder>` makes the files for npm: `@parergon/core`, `@parergon/markdown` and `@parergon/react`, with no sample data in them. It publishes nothing (ADR-056).
- Every change installs those files by name from a local registry, and follows the React README to the letter in a new Next.js app.
- A test lists every name an app can import, so a change to one is seen.
- `readResult(result)` in `@parergon/react/describe` opens nested rows, describes them and reports what stood in the way, in one call. `readTools` does it for the tool results in a message. A result kept in GraphQL connections is drawn without the app calling `tidy`.
- `readResult(result).reasons` says why rows are a table where a chart might be expected, such as `out-of-order` or `units-unknown`.
- `onProblem` says `not-a-date`, with the row, when one value keeps a field of dates from being a line, and `nested-rows` when rows have nothing at their own level.
- `createAnswer({ components })` in `@parergon/react/headless` draws every answer with an app's own components: no stylesheet, no class names and no element of ours. Only a table must be given; what is not connected yet is shown in it (ADR-052).
- `replaceComponents(defaultCatalog, { Kpi })` swaps some built-in components and keeps their rules. The props of every built-in type are typed from its schema (`StandardProps`).
- `examples/your-design`: three tool results in three design systems, with under 30 lines to connect each.
- The status page says which parts are core, which are optional and which are examples (ADR-053).
- `tidy(result)` in `@parergon/react/describe` makes columns from values up to four levels inside rows, lists of one, column names beside rows, and names that are dates. It takes names for cells that have none. It converts nothing and reports what it leaves.
- Corrections for `describeData` and `toolDescriptors`: by path, rename a part or field, set or remove a unit, hide it, or keep rows in a table. `onProblem` reports one that does not fit. A descriptor has `fields` for the same notes (ADR-050).
- `@parergon/angular` draws the whole built-in catalog: CodeBlock, Citation, Image, Checklist, Timeline and Markdown are new. It lays out data on its own (`descriptors`, `mode`, and `describeData` in `@parergon/angular/describe`), takes shared settings (`provideParergon`), brands, motion, source lines, streaming text, annotations and components of your own, and its charts set a shared selection (ADR-051).
- `@parergon/angular/grid`, `/viz`, `/gate` and `/runs`: the grid, the larger charts, gated actions, and runs with the workspace, held to React's markup by tests (ADR-051).
- `describeData(result)` in `@parergon/react/describe` writes the descriptors for automatic mode from the data alone, with fixed rules and no model. `toolDescriptors` does the same for the tool results in a message, by the name of the tool (ADR-050).
- `whole: false` on a descriptor says its rows are not parts of one total, so they are never drawn as slices.
- On the front page: paste your own JSON and see the layout, and a simulation of how much a model types with and without Parergon.
- The front page says what Parergon is and shows it: four questions, each answer as plain text, as an interface and as JSON; the layout picked from the shape of the data, with the reason; and follow-ups that patch one answer (ADR-049). The first answer is laid out by Parergon alone, and the code shown is the code for it. It replaces the savings demo of ADR-048.
- The AI SDK adapter's tool states now include `output-denied` in their type. It was already handled when it arrived.
- Gated actions (`@parergon/core/gate`, `@parergon/react/gate`, `gate.css`): your server prepares a plan, the reader sees what would change, and approving sends that plan's id with one idempotency key. Covers expiry, changes since it was shown, and replies that never came. Your server must still check the key, permission, time and fingerprint (ADR-047).
- `Variance` (in `decisionSet`, `@parergon/react/extras`): why a total moved between two periods or from plan to actual, by row or by price and volume, with parts that add up exactly and the method in words. The sums are in `@parergon/core/decide`: `attribute`, `attributeBetween`, `partsOf`, `rank` (ADR-046).
- Charts choose in a shared selection: press a bar, a slice, a line or its legend name, by pointer, touch or keyboard; press again to clear. A mark whose name is shared or missing only follows.
- `ParergonGrid` sorts by several columns: hold Shift, Ctrl or Cmd and press another header, or use the new Sort button. The order is numbered and announced.
- `@parergon/angular` draws every control, Tabs, Accordion, Ranking, Gauge and Steps, and runs host actions through a new `actions` input, with confirmation, payload checks and the same words as React.

- `Calculation`: a figure worked out in the open from host data and the reader's controls (add, subtract, multiply, divide, min, max; 2 to 8 terms). Every term is a binding or a `{ "state" }` key, never a typed number. The result goes into local state under its `stateKey`, so calculations chain and move together; a loop blanks only the calculations in it (`calc.cycle`), a repeated key degrades the second (`calc.duplicate-key`), and adding or comparing terms in different units is refused. A switch counts as 1 or 0 (ADR-045).
- Shared selection: `selectKey` and `defaultSelected` on Table, Ranking, LineChart, BarChart and DonutChart. A click on a table or ranking row picks its id; every component with the same key marks it, and any binding can follow it with `{ "filter": { "field": …, "eq": { "state": … } } }`. (ADR-045).
- A Studio example, "Market and travel briefing": two tickers sharing one selection across a table, a bar chart and a KPI, and a trip budget chained from two sliders and a switch.

- Copying code now answers in place: the copy icon gives way to a check that draws itself in, the word changes under a short blur, and a soft pill takes the success colour (or the danger colour, with a small shake, if copying failed). The pill is drawn 26px tall inside the same 36px (44px on touch) target. React and Angular share it through one `data-copied` attribute.

- `@parergon/angular` draws text as Markdown, from `@parergon/markdown`: GFM, code with a copy button, footnotes, MathML maths, links by `urlPolicy`, images only from allowed origins. Built element by element from the sanitized tree, never with `innerHTML`; loaded on first use; only a changed block is parsed while streaming, and a growing paragraph stays the same element. Ten samples are drawn by React and Angular and compared with one set of files.
- `attributesOf` in `@parergon/markdown`, for a renderer that builds elements from the tree itself.

- `@parergon/angular` draws LineChart, BarChart, DonutChart and Sparkline, from chart geometry now in `@parergon/core/catalog` (`lineChart`, `barChart`, `donutChart`, `sparkline`, `niceTicks`). A test holds React's charts to the same paths, bars, labels and summaries.

### Changed

- `describeData` is more careful: lines need even gaps and do not join forecasts to actuals; running totals, changes and far-apart figures get their own axis; total rows stop bars; fractions get no percent sign; ids, coordinates and times are not amounts; paging is left out.
- Automatic mode puts one figure and the charts in its unit on one card, and leaves out a table that would only repeat the bars.
- `<parergon-message>` no longer takes `registry`, and `drawnTypes` is no longer exported from `@parergon/angular`: a `catalog` replaces both.
- Automatic mode draws a series that arrives newest first as a line, oldest first. It used to stay a table.
- Automatic mode charts a single measure that has no unit. It used to stay a table.
- A Markdown table's scroll region is named after its columns ("Table: Month, Revenue"), so two tables on a page can be told apart. The same in React and Angular.
- `brands` moved from `@parergon/react` to `@parergon/react/brand`, beside `checkBrand`.
- A unit ending in `/100` is refused unless every field it is given to is named as cents (`total_cents`, `totalCents`) or listed in the new `policy.cents`. Angular has a `cents` input. `checkPlan` no longer takes `notes`.
- A question before an action takes focus itself, not its Confirm button, so a second or held Enter no longer answers it. When `confirm` is a fixed string, the payload is written under it.

### Fixed

- `ParergonMessage` given data and no words drew nothing. It now draws the data.
- A token redraws only its own message. Before, it redrew every message that shared the store, and every message in a list the host redraws. `getVersion` takes a message id.
- `ParergonProvider` takes `cents`, the list of fields that hold cents. Without it a React app could not vouch for one whose name does not say so, except in a store of its own.
- A `Calculation` that rests on a control the model placed says so ("Rests on suggested values: Days") until the reader sets it. Before, a slider starting at a made-up figure could pass as a worked-out one.
- An action whose payload points at data that is not there is not sent. Before, the app got `undefined`.
- `@parergon/angular` checks a store's surfaces when the store was made without its registry, lays `data` over a store as React does, and reports what a store refused.
- Text that cannot be drawn, or whose module does not load, is shown as plain words. Before, it took the whole page of the host with it. A part that failed to load is asked for again.
- A long run of blank lines in a list no longer throws, an answer with many citations is parsed once per block and not once per citation, and a very long chart label no longer freezes the page.
- A message or a control named after something every object has, such as `toString`, works like any other.
- While its part loads, a Ranking with a change column and a Calculation whose working wraps hold the height they will have, in any font, and a waiting Slider is not read out at a position it does not have.
- On a phone the grid's buttons go under its title and no longer squeeze it.
- Choosing a row no longer fades the legend of a chart with several series.
- One answer drawn twice on a page in Angular no longer shares element ids.
- Selects, text fields, checkboxes, switches, segmented controls, buttons and forms are in the first load again. For a day they came with a part that loads later, so an answer drawn at once moved by up to 91px when they arrived, and server-rendered answers had only their names.
- A component that does load later (Slider, Stepper, Choices, Ranking, Gauge, Steps, Calculation) holds its place in its own shape, within a pixel of its final size, and claims no value, choice or status while it waits.
- Such a component no longer loses its element, and the reader's focus with it, the first time the answer changes after it arrives.
- An artifact that filled its place, and a dock whose workspace came or went, called their hooks in a different order. React warned, and could have mixed up their state.
- In Angular, `<parergon-message>` rendered inline, and an inline box cannot be a size container, so none of the stylesheet's container queries applied: on a phone, figures kept their desktop layout and charts sat two to a row, breaking titles mid-word. The host is now a block.
- Charts in a grid sit one to a row until each would still have a chart's width (a message of 640px), in React and Angular.
- A donut's legend in a narrow card keeps each share beside its name, with the amount underneath; a chart title breaks only between words.
- Bar and axis names are fitted by the widths of their letters, not their count, so "Business" and "Enterprise" are no longer cut where they fit. The y-axis gutter is measured the same way.
- A chart stretched to a taller neighbour in a row stands on its card's floor instead of above an empty band.
- A donut chart in a narrow card answered to the whole message's width and squeezed its legend into a thin column. It now answers to its own width.

- `@parergon/angular` (new, Angular 22): `<parergon-message>` draws Heading, Text, Callout, Stack, Row, Grid, Card, Section, Divider, Kpi, Table, KeyValue and Progress, from a finished message or a streaming store, with signals and `OnPush`. Published in Angular's partial format. Charts, Markdown, controls and actions are not drawn yet (ADR-044).
- `@parergon/core/catalog`: the schema builder, number formatting and the definitions of the standard components, shared by every renderer. A test holds React's definitions equal to these.
- `@parergon/core/runs` and `@parergon/react/runs`: runs beside the message stream. A place held at its final size for each artifact, every attempt at a step kept, `[[artifact:id]]` anchors in prose, reset, and snapshots that are checked again on resume. Typed artifacts compile into ordinary plans (ADR-039).
- `@parergon/react/experience`: `ParergonExperience`, a profile (quiet by default, balanced, expressive), density and motion policy for part of an app. Transitions are named by event, and recipes are checked as data. The reader's reduced-motion setting always wins (ADR-042).
- `ParergonGrid` has filters in the header (contains, lowest and highest), resizable columns by pointer and keys, and takes column tables such as Apache Arrow tables as they are (no dependency). A question about selected rows says which filters were on.
- `ParergonWorkspace`: pin any artifact to a dock beside the conversation and open it in a drawer (Explore, Data & lineage, Compare). A pin keeps the artifact's identity and lineage and says whether it is current, a snapshot of an earlier revision, or historical. Docks can be saved and come back checked (`serializeDock`, `hydrateDock`). The drawer exports an artifact as JSON with its lineage, and hands it to the app's `onPromote` when there is one.
- A chart and its table share the reader's row and picked span: switch views and you are on the same row; pick a span in the table and ask about it from the chart. New data finds these rows again by datum id. The new view fades in (`chart.view`).
- New values for the same chart move each mark to its new place in balanced and expressive experiences (a move, never a count; streams are drawn as they come), and bars are revealed from their own baseline. One identity check, `correspond`, underlies every chart transition.
- Charts can name each row's observation (`datum: { key }`), and a bar chart and a line chart of the same observations morph into each other: each bar contracts to its point as the line appears. Anything that would change an observation's meaning crossfades instead, with a reason code (`morphPlan` in `@parergon/core/viz`).
- A motion coordinator per experience boundary: a pure planner decides what moves, in what order, and what is instant (superseded, out of view, from history, or past six at once); an executor plays it, interruptibly. Run steps, marks and artifacts use it.
- Streaming answers settle without moving: finished paragraphs are never redrawn, new ones fade in once, and the caret takes no width.
- `@parergon/core/grid` and `@parergon/react/grid`: `ParergonGrid`, a table read into typed columns that keeps only the rows in view in the page, sorts from its headers, moves by keys, and totals a selection. A selection on a grid or a chart becomes a question with `onAsk`, with figures only when the host includes them (ADR-041).
- `@parergon/core/viz` and `@parergon/react/viz`: `ParergonChart`, from one checked description to an SVG or Canvas painter, with declared field types, one unit per chart, LTTB thinning that says so, a table and arrow-key reading for every chart, and highlighting by series id across a `VizGroup` (ADR-040).
- `@parergon/react/extras`: `Total`, a sum a reader can take apart, `Statement`, a sentence whose figures are bound to data and say where they came from when pressed, and `Verdict`, a label the data has to earn.
- More extras, in `chartSet`, `compareSet`, `planSet` and `insightSet`. Their styles are in `@parergon/react/extras.css`.
- `@parergon/react/packs`: 26 cards for 11 kinds of business, each filled from one path. `suggest` picks finished cards from your data, and `compose` puts them on a surface.
- `Design`, a card a model lays out from approved parts. It cannot add a figure of its own.
- `withheld` on a bound value: where something was taken out of it, so a component does not add up the rest.
- `@parergon/react/prompt`: `promptFor` writes the prompt for a catalog, `questionFor` describes your data without its values, `readPlan` and `checkPlan` read a reply and say what is wrong with it. The Studio has a page for it.
- `workSet`, in the extras: `Derived` works one figure out from two and shows how, and `Groups` totals, averages or counts rows by a field.
- `analysisSet`, in the extras: `Histogram`, `BoxPlot`, `Retention`, `ControlChart`, `Projection`, `Pareto`, `Sensitivity`, `Experiment`, `BreakEven` and `WhatIf`. Each works out its own sums, shows them on request, and says when the data cannot carry the claim.
- A gallery of every component in every state, and a check in CI that says which of them look different from the last version.
- Units that say how a figure is stored: `"USD/100"` for cents and `"ratio"` for a number from 0 to 1.
- `checkPlan` finds filter words spelled another way, cents and ratios a hundred times out, currencies mixed or mislabelled, fields that hold no numbers, and series too far apart to share a chart. `questionFor` takes `today` and `words`.
- `checkPlan` also finds a day compared with months, which leaves the month out, and rows that were not added up before they were charted.
- Live answers in the Studio. A question without a recorded answer goes to Gemini through `apps/worker`, which also serves the site.
- `checkPlan` asks whether a figure covers what it says: part of the rows, one currency of several, dates the rows do not reach, missing values, and rates that were summed or averaged. It takes `words` and `notes`.
- 24 fixed questions with right and wrong answers, in `tests/semantic`, to score any model.
- `fromAGUI` and `createAGUISession`, for part of AG-UI 1.0.
- An example app on the AI SDK with a real model, in `examples/ai-sdk`.
- A check that installs the packed packages outside the repository, under React 18 and 19. Both are now `0.1.0-alpha.0`.
- Trials, in the Studio: eight questions on made-up figures, to find out whether people read a chart or a table better. `packages/trials` makes other layouts of one answer, shows that each says the same, and adds up the results. It is a pilot, and no one has taken part yet.
- `answerWith`, in `@parergon/react/prompt`: asks any model, sends a plan that breaks a rule back once, and has one that does not read again by a second reader. The Studio's live answers use it and say what came of it.
- 18 more fixed questions, kept back from the making of the second reader, and the trial that decided whether it ships.
- `@parergon/react/agents`: 15 cards for what an agent does besides answering, in six packs. Sources and evidence, plans, runs and tool calls, approvals and changes, automations, memory and files. They draw your app's records, so a model cannot write "approved". A button on an approval works only when it carries exactly the id on show.
- A recorded answer in the Studio where an agent asks before it acts.
- `requiresBindings` in a component definition, for a prop that is an object of pointers.
- `store.getDiagnostics(messageId)`. Refusals in a stream now also reach `onDiagnostic` on the provider.

### Changed

- A pipe filter treats a missing field as null, so `ne: null` drops rows without it.
- `Receipt` says when a bill adds up, and not only when it does not.
- The site is at [parergon.ostriumlabs.org](https://parergon.ostriumlabs.org/), on Cloudflare. It was on GitHub Pages.
- The landing page shows one answer before and after, side by side, and has a switch between light and dark.
- `checkBrand` and `contrast` moved to `@parergon/react/brand`.
- `createEngineStore` keeps no log unless you pass `record: true`.
- `ParergonMessage` with `store` needs `messageId`, and the types say so.
- In automatic mode the figures come first, and anything marked `evidence` comes after the text.
- The Studio has a calmer layout: the catalog lists what each component takes only from your data, and its spec stays beside the example.
- The site opens on a landing page. The showcase moved to `/showcase/`, and old links still work.
- Dates such as `2026-03-05` are written out in tables and on axes.

### Fixed

- On a phone, the landing page could grow wider than the screen around the cards for each business, leaving the page zoomed out with empty space on the right. The page no longer scrolls sideways, and each row that does scroll sideways keeps everything inside it.
- On the landing page at night, the filled part of the June slider was too faint to read against the frame's mat (2.4:1). Fills now use the lighter oxblood the showcase and the docs use, and a button under the pointer darkens rather than fading towards its white text.
- On the landing page, hover styles no longer stay on a link or button after it is tapped, and the primary buttons keep an outline in forced-colours mode.
- A pipe could not sort, filter or add up a field with a space or an accent in its name.
- On the site, a page opened while a deploy was going out could stay without its styles for good: the browser was told to keep the missing file for a year.
- On a touch screen, the reading of a chart went away as the finger left it.
- Long names were squeezed into a column of letters in `Match` and `Scorecard`, and ran out of `Versus` and `Heatmap`, in a narrow space. A `Match` with many parts ran out of its card.
- A withheld value could be worked out by sorting, filtering or limiting on it, or appear when rows were added before it.
- An A2UI agent could read host data back through an event, or a link it built.
- Right to left was broken in production builds.
- Every part that arrived in a stream made the browser restyle the whole answer.
- A very long figure ran out of a narrow list of KPIs.
- A large figure could break over two lines and read as another number.
- `motion="none"` left charts and small transitions moving.
