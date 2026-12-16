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
| `onDiagnostic`, `className`, `id` | As you would expect |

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
| `getLog()` | Every input so far, for a replay. Pass `record: false` to keep none |

The store belongs to no framework. It comes from `@parergon/core`, which has no dependencies.

## Catalog helpers

| Name | What it does |
|---|---|
| `defaultCatalog` | The {{count}} built-in components |
| `defineComponent({ definition, component, fallbackText })` | Types one of your own |
| `registryFromCatalog(catalog)` | The registry a store needs |
| `s` | A small schema builder |
| `describeSchema(schema)` | Reads a schema made with `s` |

## Brand helpers

`brands` has Gallery, Harbor, Ember and Graphite. `checkBrand(brand)` lists what is hard to read, and `contrast(a, b)` gives the ratio of two hex colours.

## Server rendering

Pages drawn on a server need the Markdown component up front:

```tsx
import { Markdown } from "@parergon/react/markdown";

<ParergonProvider markdown={Markdown}>…</ParergonProvider>;
```

These docs are drawn that way: each example is in the HTML before any script runs.

## Adapters

From `@parergon/core/adapters`: `fromUIMessage` for the AI SDK, and `fromA2UI` and `createA2UISession` for A2UI. They are separate, so apps that do not use them do not load them.
