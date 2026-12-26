<p align="center">
  <a href="https://parergon.ostriumlabs.org/docs/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-wordmark-dark.svg">
      <img src="docs/assets/logo-wordmark-light.svg" alt="Parergon" width="340">
    </picture>
  </a>
</p>

<p align="center"><strong>Turn AI responses into interfaces.</strong></p>

<p align="center">
  <a href="https://github.com/Kesh3805/parergon/actions/workflows/ci.yml"><img src="https://github.com/Kesh3805/parergon/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-7c1023" alt="License: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/react-18%20%7C%2019-15181a" alt="React 18 and 19">
  <img src="https://img.shields.io/badge/angular-22.2%2B-15181a" alt="Angular 22.2 or newer">
  <img src="https://img.shields.io/badge/npm-not%20published%20yet-lightgrey" alt="Not on npm yet">
</p>

<p align="center">
  <a href="https://parergon.ostriumlabs.org/docs/">Docs</a> ·
  <a href="https://parergon.ostriumlabs.org/showcase/">Showcase</a> ·
  <a href="https://parergon.ostriumlabs.org/studio/">Studio</a> ·
  <a href="https://parergon.ostriumlabs.org/docs/status/">Status</a>
</p>

Interactive answers like ChatGPT's, inside your own app, with your own components. Parergon is an open-source SDK for React and Angular that draws charts, tables, cards and forms while the answer streams. Bring your own model, data and design. It works with React 18 and 19, and with Angular 22.2 or newer. It is early, and not on npm yet.

## Try it

[Open the front page](https://parergon.ostriumlabs.org/) and ask one of its four questions. The first is laid out by Parergon from the data, and the code for it is on the page. Each answer can be seen as plain text, as Parergon draws it, and as the JSON a model would send. Those answers were written ahead, and the page calls no model.

## Who it is for

React and Angular developers whose AI app gets structured results back, such as rows from a database or the output of a tool, and has to show them well. If your answers are mostly prose, a Markdown component is enough.

## How it works

- The model sends a small plan in JSON, and never code. The engine checks it and draws it.
- With no plan at all, fixed rules pick the layout from the shape of your data: a trend becomes a line, a few parts become a donut, rows inside rows become a table with headings. A value that is not shown is reported.
- A follow-up is a patch to the same answer. Your app applies it with `store.revise`, and what the reader changed is kept.
- [Ask your data](https://parergon.ostriumlabs.org/docs/ask/) turns a question about rows into an answer the reader can change by pressing: take a condition away, compare with the month before, and it is worked out again without asking the model.
- A KPI, a table or a chart may only point at data your app supplied. If a model types a number into one, that plan is refused, and the reader still gets the text.

A first answer, with no model at all:

```tsx
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { brands } from "@parergon/react/brand";
import "@parergon/react/styles.css";

const total = [{ path: "/total", kind: "metric", label: "Revenue", unit: "USD" }] as const;

export const Answer = () => (
  <ParergonProvider>
    <ParergonMessage message="Revenue is **still rising**." data={{ total: 1482000 }} descriptors={total} />
  </ParergonProvider>
);
```

The same answer in Angular:

```ts
import { Component } from "@angular/core";
import { ParergonMessage } from "@parergon/angular";

@Component({
  selector: "app-answer",
  imports: [ParergonMessage],
  template: `<parergon-message message="Revenue is **still rising**." [data]="{ total: 1482000 }" [descriptors]="total" />`,
})
export class Answer {
  readonly total = [{ path: "/total", kind: "metric", label: "Revenue", unit: "USD" }] as const;
}
```

Its styles go in `angular.json`. [Everything about Angular](https://parergon.ostriumlabs.org/docs/angular/).

## What it does

- **A model picks the components.** A chart, a table, a form or a component of your own, arranged as it likes.
- **Your data fills them.** Where a figure belongs, the plan holds a pointer such as `{ "path": "/revenue" }` into data your app supplied.
- **It all streams.** Text, components and data arrive as ordered events. A lost, repeated or out of order event does not break the page.
- **No code from the model runs.** Answers are JSON, checked against a component list you control. Unknown components, unsafe links and unregistered actions are refused with a reason.
- **You choose who plans.** Pass a string and it is a Markdown renderer. Describe your data and fixed rules pick the components. Or let a model send the plan.
- **Readers can ask more of it.** Filters, sliders and tabs work in the page, and a [total comes apart](https://parergon.ostriumlabs.org/docs/components/total/) to show what it would be without a part. A figure in a sentence says [how it was made](https://parergon.ostriumlabs.org/docs/components/statement/) when pressed, and a label such as "Costs least" goes to [whoever the data says](https://parergon.ostriumlabs.org/docs/components/verdict/).
- **It is accessible and branded.** Charts have tables, motion respects reduced motion, and four brands are checked for contrast in light and dark.

The docs and the showcase run in the browser with recorded answers, and call no model. In the Studio you can ask your own question: Gemini plans the answer over a made-up shop's data. It is told what the data is called and none of its figures, and what it plans is checked like any other.

<p align="center">
  <a href="https://parergon.ostriumlabs.org/showcase/#c=analysis"><img src="docs/assets/total.gif" width="760" alt="An answer about the second quarter. The total, $1,482,000, opens into April, May and June. June is pulled away and the total becomes $960,000."></a>
</p>

### What it does not do

It does not call a model, host anything, or check what a model writes in plain sentences. If a sentence says revenue doubled, Parergon shows that sentence. The [security page](https://parergon.ostriumlabs.org/docs/security/) says exactly where the line is.

## Features

| | |
|---|---|
| **39 built-in components** | Text, Markdown, callouts, citations and code; stacks, grids, cards, tabs and accordions; KPIs, tables, key-value lists, progress, gauges, steps and calculations; line, bar, donut and sparkline charts; buttons, forms, selects, sliders, switches, steppers, choices and ranking; images, checklists and timelines |
| **35 extras** | Load only if you import them: a total to take apart, sentences whose figures say where they came from, labels the data has to earn, figures worked out from others, and sets for charts, comparing, planning, insight, analysis and decisions |
| **26 business cards** | Boarding passes, receipts, recipes, rotas and more, in 11 packs. A model names the card and says where the record is; the card finds the fields and works out the rest. `suggest` picks cards from your data with no model at all |
| **15 cards for agents** | Sources and the evidence for a claim, plans, runs and tool calls, approvals, changes before and after, automations, memory and files, in 6 packs. An approval card passes on an answer and never allows anything: your app decides |
| **The prompt, written for you** | `promptFor` describes your catalog to a model, `questionFor` describes your data without a value in it, and `checkPlan` turns a bad answer into words the model can act on |
| **A card the model designs** | It says what goes beside what, from approved parts. It writes no markup, styles or figures |
| **Streaming engine** | Events put in order, pointers into your data with six states (present, missing, withheld and so on), filters and totals, changes to data or plan afterwards, and replay |
| **Markdown and maths** | GitHub-style Markdown with raw HTML removed, loaded with the first text or passed in for server rendering. Maths appears once the page's script runs |
| **Charts** | SVG charts of our own. Line, bar and donut charts each open as a table |
| **Adapters** | AI SDK `UIMessage` (`fromUIMessage`) and a subset of A2UI 1.0 (`createA2UISession`) |
| **Actions** | Host actions with optional confirmation, registered by name |
| **Your own components** | Swap one of ours for yours, or [draw every answer with your components only](https://parergon.ostriumlabs.org/docs/your-design-system/), in React and in Angular |
| **A large grid, larger charts and a workspace** | Imports of their own: a grid that keeps the reader's selection and place while its data changes, charts in SVG or Canvas, and pins in a drawer |
| **Themes** | Four brands (Gallery, Harbor, Ember, Graphite), light and dark, `checkBrand` for contrast, and `--prg-*` tokens |
| **Motion** | Figures settle in, lines draw, bars rise, only changed digits roll. A figure never counts up through numbers that are not real. Off with `motion="none"` or reduced motion |
| **Small** | The first JavaScript load is under 45 KB compressed, without React, and every change is checked against that. Styles add about 14 KB, and Markdown loads with the first text |

## Packages

| Package | What it is |
|---|---|
| `packages/core` (`@parergon/core`) | Zero-dependency engine: protocol types and guards, bindings with value states, operator pipes and local state, an RFC 6902 subset, a Standard Schema registry, the surface validator, the streaming reducer and store, resolved frames, replay, automatic-mode composition, and the AI SDK and A2UI adapters |
| `packages/react` (`@parergon/react`) | Provider, message renderer, per-node error boundaries, the 39 built-in components, extras, business cards, agent cards, lazy Markdown, SVG charts, host actions, brands and motion |
| `packages/angular` (`@parergon/angular`) | The same answers in [Angular 22.2 or newer](https://parergon.ostriumlabs.org/docs/angular/): every component and card, streaming, actions, server rendering, and your own components in place of ours |
| `packages/cards` (`@parergon/cards`) | The extra, business and agent cards for renderers other than React, bundled from React's source. `@parergon/angular` brings it along |
| `packages/markdown` (`@parergon/markdown`) | The Markdown parser and sanitizer that both React and Angular use |
| `packages/trials` | Not for apps. It makes other layouts of one answer, shows that each says the same, and holds [a trial](docs/trials-protocol.md) of which people read best. No one has taken part yet |
| `apps/docs` | Guides, reference and a page for every component, with examples that run in the page |
| `examples/ask`, `examples/ask-angular` | A chat on the AI SDK that answers questions about 4,000 orders with a real model, in React and in Angular. [The guide](https://parergon.ostriumlabs.org/docs/ask/) |
| `apps/showcase` | An assistant app with its own shell and brand: seven recorded answers, with a total to take apart, cards made for travel and a made-up number to see refused. Its second page [answers questions about data](https://parergon.ostriumlabs.org/showcase/ask/), or about JSON of your own |
| `apps/studio` | A chat whose recorded answers stream through the engine, plus devtools: step through events, browse the catalog, see where each bound value came from, take part in a layout trial, inject faults, and export a scenario as React, JSONL or a Vitest test |

## Install

Parergon is **not on npm yet**, and the package names may change before it is. To use it today you need Node 24.15 or newer and pnpm:

```sh
git clone --depth 1 https://github.com/Kesh3805/parergon
cd parergon
pnpm install
pnpm packs react   # or: pnpm packs angular
```

It ends with the `npm install` line to run in your own app. To work on Parergon itself, run `pnpm build` and start one of the apps in `apps/`.

## Quick start

The example at the top, with your own text and data, and a source under the figure:

```tsx
import { ParergonMessage, ParergonProvider, type DataDescriptor } from "@parergon/react";
import "@parergon/react/styles.css";

const descriptors: DataDescriptor[] = [{ path: "/total", kind: "metric", label: "Revenue", unit: "USD", provenance: { source: "Finance export", asOf: "2026-06-30" } }];

export const Answer = ({ text, result }: { text: string; result: { total: number } }) => (
  <ParergonProvider onDiagnostic={(d) => console.warn(d.code, d.message)}>
    <ParergonMessage message={text} data={result} descriptors={descriptors} />
  </ParergonProvider>
);
```

No description yet? `describeData(result)` from `@parergon/react/describe` works one out from the names and values, with no model. [Try it with your own JSON](https://parergon.ostriumlabs.org/#own).

Pass `onDiagnostic` while you develop: anything the engine refuses is reported there with a code and a reason. Where a plan was refused, readers see "Part of this answer could not be shown."

## Examples

These are in React. The [Angular page](https://parergon.ostriumlabs.org/docs/angular/) has the same in Angular.

### Stream a planned answer

A model can also plan the interface. It names components and points at data; it never sends code or figures. Your server [wraps its plan in events](https://parergon.ostriumlabs.org/docs/models-and-agents/). Create a store, dispatch events as your transport delivers them, and render by message id:

```tsx
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type HostAction, type StreamEvent } from "@parergon/react";

const actions: Record<string, HostAction> = {
  change_plan: { confirm: (payload) => `Switch to ${payload?.["plan"]}?`, handler: async (payload) => ({ message: `Switched: ${JSON.stringify(payload)}` }) },
};
// The store checks events as they arrive, so it needs the action names too.
const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog), policy: { actions: Object.keys(actions) } });

const event = { v: 1, messageId: "a1", streamId: "s1" } as const;
const events: StreamEvent[] = [
  { ...event, seq: 0, type: "message.start", data: { months: [{ month: "May", revenue: 489000 }, { month: "Jun", revenue: 522000 }] } },
  { ...event, seq: 1, type: "text.delta", partId: "intro", delta: "Revenue is **still rising**." },
  {
    ...event,
    seq: 2,
    type: "surface.snapshot",
    surface: {
      id: "sales",
      revision: 0,
      rootId: "root",
      nodes: {
        root: { id: "root", type: "Stack", props: {}, children: ["total", "upgrade"] },
        total: { id: "total", type: "Kpi", props: { label: "Two months", unit: "USD", value: { path: "/months", pipe: [{ sum: "revenue" }] } } },
        upgrade: { id: "upgrade", type: "Button", props: { label: "Switch to Pro", onPress: { action: "change_plan", payload: { plan: "pro" } } } },
      },
    },
  },
  { ...event, seq: 3, type: "message.end" },
];
for (const e of events) store.dispatch(e);

export const Streamed = () => (
  <ParergonProvider actions={actions}>
    <ParergonMessage store={store} messageId="a1" />
  </ParergonProvider>
);
```

`seq` counts up from 0 within a stream. A gap waits for the missing event; a duplicate is ignored. The [Studio](https://parergon.ostriumlabs.org/studio/) shows these events for real answers and exports them as code. Using the AI SDK? `fromUIMessage` in `@parergon/core` turns a `UIMessage` into a message Parergon renders, and `toolDescriptors` in `@parergon/react/describe` describes its tool results by tool name.

### Take answers from an A2UI agent

[A2UI](https://github.com/a2ui-project/a2ui) is an open protocol in which an agent sends interface descriptions. In A2UI the agent also sends the data, so a number on screen can be one the model made up. Through Parergon it cannot become a figure: figures come only from `hostData`.

```tsx
import { createA2UISession } from "@parergon/core/adapters";
import { defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog } from "@parergon/react";

const session = createA2UISession({
  registry: registryFromCatalog(defaultCatalog),
  policy: { actions: ["a2ui"] },
  hostData: { revenue: 522000 }, // the agent reads it as {"@path": "/host/revenue"}
});
// For each message from the agent: session.push(message). When it finishes: session.end().
const { message, diagnostics } = session.snapshot();

export const FromAgent = () => (
  <ParergonProvider actions={{ a2ui: { handler: (event) => console.log("send to the agent", event) } }}>
    <ParergonMessage message={message} />
  </ParergonProvider>
);
```

A2UI's basic catalog covers text, layout and inputs. To let an agent use KPIs, tables, charts and your own components, give it the catalog id `PARERGON_A2UI_CATALOG`. The agent cannot write to `/host`, cannot have host data sent back to itself in an event or a link, and cannot draw a masked password field.

All 43 of A2UI's official basic-catalog examples render, and none is refused as a whole. It is a subset, and `diagnostics` lists whatever was not honoured. Not supported: input checks, choosing several options, icons, renderer functions, `sendDataModel`, and text that recomputes while someone types. Video and audio become links, and a dialog becomes a section that opens in place.

### Add your own component

```tsx
import { defaultCatalog, defineComponent, ParergonProvider, s } from "@parergon/react";

const Meter = defineComponent<{ label: string; value: number }>({
  definition: { type: "Meter", role: "data", props: s.object({ label: s.string(), value: s.number() }), bindable: ["value"], requiresBinding: ["value"] },
  component: ({ props }) => <meter aria-label={props.label} min={0} max={1} value={props.value} />,
  fallbackText: (props) => props.label,
});
const catalog = { ...defaultCatalog, Meter };

export const App = () => <ParergonProvider registry={catalog}>{/* … */}</ParergonProvider>;
```

Give the same catalog to `registryFromCatalog` when you create a store. `requiresBinding` is what stops a model from making a figure up.

Markdown loads lazily. For server rendering, pass it directly: `import { Markdown } from "@parergon/react/markdown"` and `<ParergonProvider markdown={Markdown}>`.

### Brand it

The default theme inherits the host's font. To brand it, pass a brand; set colours for light and dark separately, and check them:

```tsx
import { ParergonProvider, type Brand } from "@parergon/react";
import { brands, checkBrand } from "@parergon/react/brand";
const acme: Brand = { ...brands.harbor, name: "Acme", light: { ...brands.harbor.light, accent: "#7a1fa2" } };
checkBrand(acme); // [] when, for hex colours, every text pair is 4.5:1 and every control border 3:1
<ParergonProvider brand={acme}>…</ParergonProvider>;
```

Sizes and spacing can also be set with `--prg-*` properties on `.prg-message`.

## Status

Parergon is early. It works today with React 18 and 19 and Angular 22.2 or newer, server rendering included. It streams with lost, repeated and out of order events, and covers automatic mode, planned answers, actions and custom components.

Not there yet: it is not on npm, breaking changes will happen, number formats are US English, and models still get some questions wrong. [What was asked, and how each model did](docs/prompt-trial.md). It has not yet been tested with a screen reader by a person, or in a real product outside the project, and the Angular package has not been used outside it at all. The [status page](https://parergon.ostriumlabs.org/docs/status/) keeps the full list.

## Develop

```sh
pnpm install
pnpm verify                 # build + typecheck + tests + React 18 smoke + size budget
pnpm e2e                    # Playwright against production builds of the Studio, the showcase and the docs
pnpm consumer               # the packages as they will be published, in new React apps
pnpm consumer:next          # the same in a new Next.js app
pnpm consumer:angular       # the same in new Angular apps, the oldest and the newest supported
pnpm angular:look           # every component and card in React and in Angular, compared element by element
node scripts/pictures.mjs   # What looks different from the last commit, in every state of every component
pnpm -C apps/studio dev     # Studio on http://localhost:5178
pnpm -C apps/docs dev       # docs on http://localhost:5182
pnpm -C apps/showcase dev   # showcase on http://localhost:5180
pnpm site                   # the whole site, built into _site
pnpm -C apps/worker dev     # the site and its API on http://localhost:8787, with GEMINI_API_KEY in .env
```

For `pnpm e2e`, set `PW_CHANNEL=msedge` or `chrome` to use an installed browser, or run `pnpm --filter @parergon/studio exec playwright install chromium` first.

### Project documents

- Product baseline: [PARERGON_PRD.md](PARERGON_PRD.md)
- Architecture and plan: [docs/genesis/PROJECT_GENESIS.md](docs/genesis/PROJECT_GENESIS.md)
- Decisions: [docs/decisions.md](docs/decisions.md)
- Traceability (each requirement and its test): [docs/genesis/TRACEABILITY.md](docs/genesis/TRACEABILITY.md)
- Threat model: [docs/genesis/THREAT_MODEL.md](docs/genesis/THREAT_MODEL.md)
- Design notes: [the shared look](DESIGN.md), [landing page](docs/landing/DESIGN.md), [Studio](docs/studio/DESIGN.md), [showcase](docs/showcase/DESIGN.md), [docs site](apps/docs/DESIGN.md)

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report a way past the checks, see [SECURITY.md](SECURITY.md). Everybody who takes part follows the [code of conduct](CODE_OF_CONDUCT.md). What changed lately is in the [changelog](CHANGELOG.md).

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
