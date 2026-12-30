<p align="center">
  <a href="https://parergon.ostriumlabs.org/docs/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-wordmark-dark.svg">
      <img src="docs/assets/logo-wordmark-light.svg" alt="Parergon" width="340">
    </picture>
  </a>
</p>

<p align="center"><strong>Turn AI responses into interfaces.</strong></p>

An SDK for React and Angular that draws charts, tables, cards and forms from your app's own data, in answers people can edit.

<p align="center">
  <a href="https://github.com/Kesh3805/parergon/actions/workflows/ci.yml"><img src="https://github.com/Kesh3805/parergon/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-7c1023" alt="License: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/react-18%20%7C%2019-15181a" alt="React 18 and 19">
  <img src="https://img.shields.io/badge/angular-22.2%2B-15181a" alt="Angular 22.2 or newer">
  <a href="https://www.npmjs.com/package/@parergon/react"><img src="https://img.shields.io/npm/v/%40parergon%2Freact/alpha?color=15181a&label=npm" alt="The alpha on npm"></a>
</p>

<p align="center">
  <a href="https://parergon.ostriumlabs.org/docs/">Docs</a> ·
  <a href="https://parergon.ostriumlabs.org/showcase/">Showcase</a> ·
  <a href="https://parergon.ostriumlabs.org/studio/">Studio</a> ·
  <a href="https://parergon.ostriumlabs.org/docs/status/">Status</a>
</p>

<p align="center">
  <a href="https://parergon.ostriumlabs.org/showcase/#c=analysis"><img src="docs/assets/total.gif" width="760" alt="An answer about the second quarter. The total, $1,482,000, opens into April, May and June. June is pulled away and the total becomes $960,000."></a>
</p>

## Who it is for

React and Angular developers whose AI app gets structured results back, such as rows from a database or the output of a tool, and has to show them well. If your answers are mostly prose, a Markdown component is enough.

## Status

Parergon is an **alpha**. Names and props will still change. No product outside this project uses it, and nobody has tested it with a screen reader. Numbers are written the US English way, and models still get some questions wrong. The [status page](https://parergon.ostriumlabs.org/docs/status/) has the full list.

## Install

```sh
npm install @parergon/react@alpha      # React 18 or 19
npm install @parergon/angular@alpha    # Angular 22.2 or newer
```

Or try it first: [a chat with charts and tables in it](https://stackblitz.com/github/Kesh3805/parergon/tree/c8ef10d340f0fb2f584b155a619e7596890d1970/examples/react/assistant-ui) opens in your browser, with nothing to install. It takes about a minute to start.

## With a coding agent

```sh
npx skills add Kesh3805/parergon
```

Then ask it to "show our tool results with Parergon". [What the skill does](skills/parergon/SKILL.md).

## A first answer

`readResult` works out what to show from the data. No model is involved.

```tsx
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { readResult } from "@parergon/react/describe";
import "@parergon/react/styles.css";

const result = { orders: [{ market: "Germany", paid_usd: 420 }, { market: "France", paid_usd: 310 }] }; // what your tool returned
const { data, descriptors } = readResult(result);

export const Answer = () => (
  <ParergonProvider>
    <ParergonMessage message="Germany paid the **most**." data={data} descriptors={descriptors} />
  </ParergonProvider>
);
```

The same in Angular, with `@parergon/angular/styles.css` in the `styles` of `angular.json`:

```ts
import { Component } from "@angular/core";
import { ParergonMessage } from "@parergon/angular";
import { readResult } from "@parergon/angular/describe";

const result = { orders: [{ market: "Germany", paid_usd: 420 }, { market: "France", paid_usd: 310 }] };

@Component({
  selector: "app-answer",
  imports: [ParergonMessage],
  template: `<parergon-message message="Germany paid the **most**." [data]="read.data" [descriptors]="read.descriptors" />`,
})
export class Answer {
  readonly read = readResult(result);
}
```

You can [try it with your own JSON](https://parergon.ostriumlabs.org/#own) in the browser.

## How it works

- **A model may plan the answer.** It sends a small plan in JSON and never code. The plan is checked against a list of components you control, then drawn.
- **Figures come from your data.** Where a number belongs, the plan points at data your app supplied. If a model types a number into a KPI, that plan is refused and the reader still gets the text.
- **It streams.** Text, components and data arrive as events. A lost, repeated or late event does not break the page.
- **Readers can change it.** With [Ask your data](https://parergon.ostriumlabs.org/docs/ask/), pressing a filter or a date works the answer out again without a second model call.

## What it does not do

It does not call a model for you or host anything, and it does not check what a model writes in plain sentences. If a sentence says revenue doubled, Parergon shows that sentence. The [security page](https://parergon.ostriumlabs.org/docs/security/) says where the line is.

## Read more

- [Quick start](https://parergon.ostriumlabs.org/docs/quick-start/) and the [Angular page](https://parergon.ostriumlabs.org/docs/angular/)
- [Models and agents](https://parergon.ostriumlabs.org/docs/models-and-agents/): the prompt, the AI SDK, A2UI and AG-UI
- [Your own components](https://parergon.ostriumlabs.org/docs/your-design-system/) in place of ours
- [Every component](https://parergon.ostriumlabs.org/docs/components/), drawn live
- [Examples](examples) you can run
- [Decisions](docs/decisions/README.md): why things are as they are
- [Experiments](experiments): what we tried on models and layouts, failures included

## Packages

| Package | What it is |
|---|---|
| [`@parergon/react`](packages/react) | The components, for React 18 and 19 |
| [`@parergon/angular`](packages/angular) | The same for Angular 22.2 or newer |
| [`@parergon/core`](packages/core) | The engine: checks plans, orders events, fills in figures. No dependencies |
| [`@parergon/cards`](packages/cards) | The extra cards, bundled for renderers other than React |
| [`@parergon/markdown`](packages/markdown) | The Markdown parser and sanitizer both renderers use |

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). To report a security problem, see [SECURITY.md](SECURITY.md).

Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE).
