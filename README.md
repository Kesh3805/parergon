# Parergon

An intelligent presentation SDK for streaming AI responses: agent output becomes native, accessible UI inside your chat product, grounded in data your host trusts.

- Product baseline: [PARERGON_PRD.md](PARERGON_PRD.md)
- Architecture and plan: [docs/genesis/PROJECT_GENESIS.md](docs/genesis/PROJECT_GENESIS.md)
- Decisions: [docs/decisions.md](docs/decisions.md) · Traceability: [docs/genesis/TRACEABILITY.md](docs/genesis/TRACEABILITY.md) · Threat model: [docs/genesis/THREAT_MODEL.md](docs/genesis/THREAT_MODEL.md)
- Studio design: [docs/studio/DESIGN.md](docs/studio/DESIGN.md)

**Try it:** [docs](https://kesh3805.github.io/parergon/docs/) (every example runs in the page) · [showcase](https://kesh3805.github.io/parergon/) (an assistant built on Parergon) · [Studio](https://kesh3805.github.io/parergon/studio/) (devtools and the component catalog). All three run offline; no model is called.

## Workspace

| Package | What it is |
|---|---|
| `packages/core` (`@parergon/core`) | Zero-dependency engine: protocol types and guards, RFC 6901 bindings with value states, operator pipes and local state, RFC 6902 subset, Standard Schema registry, surface validator, streaming reducer and store, resolved frames, replay, Automatic-mode composition, AI SDK `UIMessage` adapter, A2UI 1.0 adapter (a subset) |
| `packages/react` (`@parergon/react`) | Provider, message renderer, per-node error boundaries, 38 built-in components, sanitized lazy Markdown (GFM, and maths as MathML), first-party SVG charts with table fallbacks, host actions, themes |
| `apps/showcase` | Showcase: an assistant app with its own shell and brand: an introduction, then five conversations, one per PRD flagship experience, rendered through Parergon (offline, no model) |
| `apps/docs` | Docs: guides, reference and a page for every component, with examples that run (offline, no model) |
| `apps/studio` | Studio: a chat whose recorded answers stream through the engine with their UI inline (offline, no model), plus devtools to travel through each answer's events, a catalog of every component with a live example, its props and its contract, see where every bound value came from, inject faults to see refusals, and export the scenario as React, JSONL or a Vitest test |

## Smooth by default

While an answer streams, its figures, tables and controls settle in one after another, lines draw and bars rise. When data changes, only the digits that changed roll, new rows fade in, and charts glide. A figure never counts up through numbers that are not real. A reopened conversation simply appears. Readers who prefer reduced motion get none of it, and `<ParergonProvider motion="none">` turns it off. Numbers never count up: every figure on screen is a real one.

## Use it

Parergon is **not on npm yet**. To try it, clone this repository, run `pnpm install && pnpm build`, and depend on `packages/core` and `packages/react` from a workspace, or edit an app in `apps/`.

A Markdown answer needs nothing else. With trusted data and descriptors, the same component also shows the data:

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

Pass `onDiagnostic` while you develop: anything the engine refuses is reported there with a reason. Readers see only "Part of this answer could not be shown."

### Stream a planned answer

A model can also plan the interface. It names components and points at data; it never sends code or figures. Create a store, dispatch events as your transport delivers them, and render by message id:

```tsx
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type HostAction, type StreamEvent } from "@parergon/react";

const actions: Record<string, HostAction> = {
  change_plan: { confirm: "Switch to Pro?", handler: async (payload) => ({ message: `Switched: ${JSON.stringify(payload)}` }) },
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

`seq` counts up from 0 within a stream. A gap waits for the missing event; a duplicate is ignored. The [Studio](https://kesh3805.github.io/parergon/studio/) shows these events for real answers and exports them as code. Using the AI SDK? `fromUIMessage` in `@parergon/core` turns a `UIMessage` into a message Parergon renders.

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

A2UI's basic catalog covers text, layout and inputs. To let an agent use KPIs, tables, charts and your own components, give it the catalog id `PARERGON_A2UI_CATALOG`. The agent cannot write to `/host`, cannot have host data sent back to itself in an event or a link, and cannot ask for a password.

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
import { brands, checkBrand, ParergonProvider, type Brand } from "@parergon/react";
const acme: Brand = { ...brands.harbor, name: "Acme", light: { ...brands.harbor.light, accent: "#7a1fa2" } };
checkBrand(acme); // [] when every text pair is 4.5:1 and every control border 3:1
<ParergonProvider brand={acme}>…</ParergonProvider>;
```

Any `--prg-*` token can still be overridden on `.prg-message` directly.

## Develop

```
pnpm install
pnpm verify                 # build + typecheck + tests + React 18 smoke + size budget
pnpm e2e                    # Playwright against production builds of the Studio, the showcase and the docs (PW_CHANNEL=msedge or chrome uses an installed browser; otherwise run `pnpm --filter @parergon/studio exec playwright install chromium` first)
pnpm -C apps/studio dev     # Studio on http://localhost:5178
pnpm -C apps/docs dev       # the docs at http://localhost:5182
pnpm -C apps/showcase dev     # the showcase at http://localhost:5180
pnpm site                   # the GitHub Pages site, built into _site
```

The package names and npm scope are placeholders until the first release. Nothing is published.

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
