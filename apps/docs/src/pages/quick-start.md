## Install

```sh
npm install @parergon/react@alpha
```

Your app needs React 18 or 19. For Angular, see [its own page](/angular). It is an alpha, so names and props may still change.

To look around first, open the [showcase](https://parergon.ostriumlabs.org/showcase/), or run it from a copy of the repository. For that you need Node 24 (24.15 or newer) and pnpm 10:

```sh
git clone --depth 1 https://github.com/Kesh3805/parergon
cd parergon
pnpm install
pnpm build
pnpm -C apps/showcase dev   # http://localhost:5180
```

## Draw a tool result

```tsx
import { ToolAnswer } from "@parergon/react/tool-answer";
import "@parergon/react/tool-answer.css";

<ToolAnswer result={result} fallback={<p>Nothing to show.</p>} />;
```

That is all of it. The layout comes from the data, and no model is asked. [Where it goes in a chat, and what to say about money](/ai-sdk-tool-results). With a coding agent, [our skill](/agents) does this part.

## Show an answer

`ParergonMessage` takes a Markdown string, so it can stand in for the Markdown component you already have. Give it data and a description of that data, and the same component shows a figure too.

::example quick-start

Three things happened there:

1. The sentence was drawn as Markdown, with raw HTML removed.
2. `descriptors` told Parergon that `/total` is a figure in US dollars. With no model involved, it chose a KPI.
3. The line under the figure is your `provenance`, word for word. Leave it out and nothing is claimed.

## Let it describe the data

When you only want to see something, skip the description: `readResult(result)`, from `@parergon/react/describe`, returns `data` and `descriptors` worked out from names and values. [What it reads, and what it leaves out](/automatic).

## See what was refused

Pass `onDiagnostic` while you build. Anything the engine turns down is reported there with a code and a reason. Where a plan was refused, your readers see "Part of this answer could not be shown."

## Next

Let a model plan the interface: [Streaming](/streaming). Or keep it automatic: [Automatic mode](/automatic).
