# Parergon

An intelligent presentation SDK for streaming AI responses: agent output becomes native, accessible UI inside your chat product, grounded in data your host trusts.

- Product baseline: [PARERGON_PRD.md](PARERGON_PRD.md)
- Architecture and plan: [docs/genesis/PROJECT_GENESIS.md](docs/genesis/PROJECT_GENESIS.md)
- Decisions: [docs/decisions.md](docs/decisions.md) · Traceability: [docs/genesis/TRACEABILITY.md](docs/genesis/TRACEABILITY.md) · Threat model: [docs/genesis/THREAT_MODEL.md](docs/genesis/THREAT_MODEL.md)
- Studio design: [docs/studio/DESIGN.md](docs/studio/DESIGN.md)

**Try it:** [showcase](https://kesh3805.github.io/parergon/) (an assistant built on Parergon) · [Studio](https://kesh3805.github.io/parergon/studio/) (devtools and the component catalog). Both replay recorded answers; no model is called.

## Workspace

| Package | What it is |
|---|---|
| `packages/core` (`@parergon/core`) | Zero-dependency engine: protocol types and guards, RFC 6901 bindings with value states, operator pipes and local state, RFC 6902 subset, Standard Schema registry, surface validator, streaming reducer and store, resolved frames, replay, Automatic-mode composition, AI SDK `UIMessage` adapter |
| `packages/react` (`@parergon/react`) | Provider, message renderer, per-node error boundaries, 30 built-in components, sanitized lazy Markdown (GFM + KaTeX), first-party SVG charts with table fallbacks, host actions, themes |
| `apps/showcase` | Showcase: an assistant app with its own shell and brand whose five conversations, one per PRD flagship experience, render through Parergon (offline, no model) |
| `apps/studio` | Studio: a chat whose recorded answers stream through the engine with their UI inline (offline, no model), plus devtools to travel through each answer's events, a catalog of every component with a live example, its props and its contract, see where every bound value came from, inject faults to see refusals, and export the scenario as React, JSONL or a Vitest test |

## Use it

```tsx
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import "@parergon/react/styles.css";
import "katex/dist/katex.min.css"; // only if answers contain maths

<ParergonProvider theme="system" actions={{ change_plan: { handler: changePlan, confirm: "Switch plans?" } }}>
  <ParergonMessage message={text} data={toolResult} descriptors={[{ path: "/total", kind: "metric", label: "Revenue", unit: "USD" }]} />
</ParergonProvider>
```

For streaming, create a store with the same catalogue the provider renders, feed it events from your transport, and render by id:

```tsx
import { createEngineStore, defaultCatalog, registryFromCatalog } from "@parergon/react";
const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
transport.on("event", (e) => store.dispatch([e]));
<ParergonMessage store={store} messageId={id} />;
```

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
pnpm e2e                    # Playwright against a production Studio build (PW_CHANNEL=msedge or chrome uses an installed browser; otherwise run `pnpm --filter @parergon/studio exec playwright install chromium` first)
pnpm -C apps/studio dev     # Studio on http://localhost:5178
pnpm -C apps/showcase dev     # the showcase at http://localhost:5180
pnpm site                   # the GitHub Pages site, built into _site
```

Names, npm scope and licence are placeholders pending decision (see genesis report §15). Nothing is published.

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
