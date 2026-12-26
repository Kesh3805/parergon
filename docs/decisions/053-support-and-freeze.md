# 53. Three degrees of support, and a freeze

Accepted, 24 December 2026

**Context.** There are over a hundred components, several packages and no outside users. Each component owes work at every release: its schema, partial data, streaming, keyboard, phones, themes and docs. Polish was standing in for meeting a developer who might refuse.

**Decision.** Parts are core, optional or examples, and the docs say which. Core is the built-in catalog, automatic layout, the engine, and an app's own components. The extras, the grid, larger charts, runs and gated actions are optional. Business and agent cards are examples. Nothing was deleted.

**Frozen until an outside user asks.** New card types, new frameworks, more of Angular, new motion, and front page redesigns. Fixes go on everywhere.

**Order of work.** An app's own components ([ADR-052](052-your-own-components.md)), server rendering, proof in more than one design system, then a public alpha tried by people who have never seen this repository. MCP Apps comes after that, if teams arrive with servers. Vue, Svelte, web components and React Native wait for demand.

**What would change this.** Three of ten outside teams asking for the same thing on the frozen list.
