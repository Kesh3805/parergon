# PARERGON — Product Requirements Document

**Version:** 1.1 · 14 December 2026 (v1.0: 10 December 2026; see §18 Changelog) · Open-source frontend infrastructure

## 1. Product vision

Parergon is an intelligent presentation SDK for chat applications. It renders streaming AI responses as legible prose, charts, diagrams, comparisons, media, forms and interactive visualizations, selecting presentation patterns appropriate to the information and user intent. A developer can add it to an existing React chat application without changing the conversation backend. Structured generation is an optional upgrade.

The name comes from the Greek term for a supplementary work or framing element surrounding a principal work. The response is the principal work; its presentation helps it be understood and acted upon. The name and npm scope are working proposals pending availability and trademark checks.

## 2. Problem and target users

AI application developers repeatedly build Markdown renderers, charts, cards, streaming parsers, tool-result views and UI action plumbing. Generic renderers expose component primitives but developers still need presentation policies, good defaults, accessible layouts and decisions about when rich UI adds value. Parergon provides a coherent chat-specific layer.

Primary users: React developers with existing conversational apps, analytics copilots, educational products and internal assistants. Secondary users: design-system maintainers and teams implementing declarative UI protocols.

Success means an application can replace its message renderer in minutes, keep its existing transport and state management, and progressively adopt richer output. A static site and local playground demonstrate every feature without a paid service.

## 3. Market and differentiation

| Project | Existing strength | Parergon opportunity |
|---|---|---|
| A2UI | Streaming declarative component/data protocol | Compatible ingestion and opinionated response composition |
| json-render | Catalog-constrained JSON specs and progressive rendering | Chat-aware presentation policies, curated component patterns and Markdown upgrade path |
| assistant-ui | Complete React chat primitives and runtimes | Embeddable message-level renderer usable within existing chat stacks |
| CopilotKit / AG-UI | Agent-to-application state and interactions | Focused presentation layer and adapters |
| Vercel AI SDK | Streaming messages and provider/tool integration | Drop-in renderer for message parts and grounded tool data |
| Markdown libraries | Rich text parsing and syntax highlighting | Adaptive presentation of structured information alongside text |

Reuse existing standards and libraries. Do not claim protocol novelty. Evaluate the SDK against these products on onboarding time, visual quality, compatibility, accessibility and rendering performance. The core differentiator is an excellent response composition engine with a ready-to-use design system and progressive adoption.

## 4. Flagship experiences

1. Business analysis. A user's question produces concise prose and structured data. Parergon chooses relevant KPIs, a trend chart and a comparison table with values bound to authoritative data. A period filter updates every related visual locally.
2. Learning. A response introduces a concept, presents an interactive calculator or annotated diagram and embeds a quiz with immediate local feedback.
3. Decision-making. A comparison response uses comparable attributes in a table and provides a selector that dispatches a host-approved action.
4. Technical work. Markdown, code blocks, file references and validated diagrams stream together. Completed blocks preserve state while later content arrives.
5. Compatibility. Replace a plain Markdown renderer in a demo app, then enable richer rendering for structured tool results without rewriting the chat transport.

## 5. Integration contract

Package names below are illustrative until registry availability is confirmed.

```tsx
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import "@parergon/react/styles.css";

<ParergonProvider theme="system" registry={registry} actions={actions}>
  <ParergonMessage
    message={message}
    data={trustedToolResults}
    mode="auto"
    onDiagnostic={reportDiagnostic}
  />
</ParergonProvider>
```

Three modes:
- Markdown: Accept arbitrary ordinary assistant text, including incomplete streaming text. Preserve text meaning and safe formatting.
- Automatic: Deterministically infer useful layouts from typed, app-provided data and message metadata. No additional model request. Plain Markdown remains plain if no trustworthy structure exists.
- Planned: Accept a validated declarative layout from a model or host app. Optional server-side planner sees a value-free manifest; the renderer resolves bindings from host data. Developer-controlled specs use the same validation path.

V1 input types: string, NormalizedMessage, stream of normalized events, and a small documented subset of an AI SDK adapter. The AI SDK `UIMessage` → NormalizedMessage *snapshot* adapter is P0; streaming AI SDK support and the A2UI/AG-UI adapters remain P1 (P14). Automatic mode takes host data together with Data Descriptors (§8). Existing app owns auth, conversation persistence, model requests and action execution. No mandatory backend or provider account.

## 6. Functional requirements

| ID | Priority | Requirement | Acceptance |
|---|---|---|---|
| P01 | P0 | Markdown renderer | GFM tables, lists, links, code and math; safe HTML handling; incomplete tokens do not crash |
| P02 | P0 | Incremental streaming | Text and structured parts render in order; arbitrary UTF-8 chunk splits and duplicate events handled |
| P03 | P0 | Typed catalog | Register component schema, React implementation, default/degraded output and accessibility contract |
| P04 | P0 | Data bindings | RFC 6901 JSON Pointers resolve within explicit message data; invalid/missing values produce diagnostics; 0 preserved |
| P05 | P0 | Deterministic composition | Typed metrics, tables, trends and comparisons choose predictable layouts; no irrelevant chart for text-only response |
| P06 | P0 | Declarative layout validation | Reject unknown component/action, cycles, invalid props, unsafe URLs and exceeded budgets before commit |
| P07 | P0 | Interactive state | Filters, sliders, tabs and forms survive append updates and reset on message identity change |
| P08 | P0 | Host actions | Named registered actions with typed payload, pending/result/error states and optional confirmation supplied by host |
| P09 | P0 | Design system | Responsive container-based layout, dark/light/system themes, CSS variables, typography and token overrides |
| P10 | P0 | Error isolation | Per-component error boundary, safe text fallback, developer diagnostic event |
| P11 | P0 | Playground | Fixtures, live spec editor, streaming replay, viewport/theme controls, validation inspector |
| P12 | P0 | Packaging | ESM distribution, typed exports, tree-shaking, optional modules, React 18/19 smoke tests |
| P13 | P1 | Model planner | Server-side schema constrained generation; timeout and deterministic fallback; record plan provenance |
| P14 | P1 | Protocol adapters | A2UI v1.0 subset, AG-UI message event adapter, formal compatibility fixtures |
| P15 | P1 | Advanced components | Maps, Mermaid, interactive timelines, advanced forms (multi-step, validation rules), quizzes, visual explanations, evidence links. Basic Form, Checklist and Timeline are P0 (§7). |
| P16 | P2 | Headless renderer, additional frameworks | Public core interface independent of React; Vue/Svelte only after demand |
| P17 | P2 | Catalog ecosystem | Third-party registries, version negotiation, reusable patterns and deployment examples |

## 7. Core component catalogue

Initial target: 25–30 polished components, including primitives. Catalogue definitions carry semantic role, permitted child types, typed props, binding constraints, fallback and action capabilities.

- Text: Markdown, Heading, Text, Callout, Citation, CodeBlock.
- Layout: Stack, Row, Grid, Card, Section, Tabs, Accordion, Divider.
- Data: Kpi, Table, KeyValue, Progress, BarChart, LineChart, DonutChart, Sparkline.
- Interactive: Select, Slider, Checkbox, Button, Form.
- Media/planning: Image, Checklist, Timeline (basic variants; advanced variants are P15).

Component type names use PascalCase with acronyms written as words (`Kpi`, not `KPI`).
- P1: Scatter, Heatmap, Comparison, Carousel, Gantt, Quiz, MathExplorer, Mermaid diagram, map adapter, media players, custom registered calculators.

Each visualization includes meaningful accessible text/table fallback. Charts use type-appropriate scales and labels. No generated external image requests unless a host enables and resolves media references. Prefer meaningful content and whitespace to excess cards. Publish component usage guidance and anti-pattern fixtures.

## 8. Presentation intelligence

Normalize response information into a manifest with typed data paths, dimensions, units, provenance, labels, shape and semantic roles. Deterministic intent rules select a presentation pattern when the evidence is sufficient. Suggested intents: TEXT_ONLY, METRIC, TREND, COMPARISON, BREAKDOWN, DETAIL, EXPLAIN, PLAN, INTERACTIVE.

Automatic-mode input contract. The host supplies data plus a Data Descriptor for each structure it wants presented. Shape inference from values alone is allowed only for unambiguous cases.

```ts
type DataDescriptor = {
  path: string;                       // JSON Pointer into message data
  kind: "metric" | "series" | "table" | "record" | "list";
  label?: string; unit?: string;      // host-approved label and unit
  role?: "answer" | "evidence";
  time?: { field: string; grain: "day" | "week" | "month" | "quarter" | "year" };
  dimensions?: string[]; measures?: string[];
  key?: string;                       // stable entity key for collections
  factId?: string; provenance?: { source: string; asOf?: string };
};
```

Intent rules run over descriptors, not prose.

Rules:
- Plain text defaults to Markdown. Do not infer factual KPI values from ambiguous prose.
- One metric may use inline emphasis or a KPI depending on context. Multiple comparable metrics may use a grid.
- Time-series data may become a line chart if time order and units are valid. A single row stays text/table.
- Composition uses a finite pattern library, with budget limits on nodes, depth, chart points, and nested cards.
- Separate the answer from its evidence; avoid repeating the same fact in prose, cards and chart titles. Deduplicate by explicit fact ID where available, never merge ambiguous entities.
- Preserve zero and distinguish null, missing, suppressed and loading.
- Keep table as a chart fallback. Avoid forced pie charts when totals, categories or units are incompatible.
- Model-generated presentation can propose layout and approved labels, but cannot invent bound values. When no structured data exists, allow ordinary prose and clearly marked authored explanation.

A planner works against the manifest of allowed components and available data. Validate output against the schema and host policy. A deadline returns the deterministic result; late plans cannot replace stateful completed blocks without explicit upgrade policy. P0 requires no model planner.

## 9. Architecture

```mermaid
flowchart TD
    T[Existing chat transport] --> A[Message adapter]
    D[Host data and provenance] --> N[Normalized response store]
    A --> N
    N --> M[Manifest and intent rules]
    M --> P[Pattern compiler or optional planner]
    P --> V[Schema and policy validator]
    R[Component registry] --> V
    V --> S[Revisioned surface store]
    N --> S
    S --> B[Typed binding resolver]
    B --> U[React message renderer]
    U --> L[Local interaction store]
    L --> U
    U --> H[Host action dispatcher]
```

Core runtime: TypeScript, explicit immutable snapshots and useSyncExternalStore with selector-based subscriptions. React renderer uses stable keys scoped to message/surface/node. Use parser ASTs rather than evaluating generated JSX or JS. Integrate existing libraries for Markdown, charts and components rather than implementing unnecessary primitives.

Suggested monorepo:
- packages/core: schema, registry, normalized message model, policy, bindings and streaming reducer.
- packages/react: renderers, provider, component boundaries and state hooks.
- packages/catalog: styled components and theme.
- packages/markdown, packages/charts: optional heavy features with lazy loading.
- packages/adapters: AI SDK and standard protocol adapters.
- packages/planner: optional server-only planner.
- apps/studio and apps/docs: examples and integration documentation.
Keep package count practical; initially publish core and react with subpath exports, split modules when release needs justify it.

## 10. Protocol and lifecycle

Internal normalized representation, versioned independently of upstream wire formats:

```ts
type Message = {
  id: string;
  parts: Array<TextPart | SurfacePart | ToolPart>;
  status: "streaming" | "complete" | "error";
  stream: "live" | "buffering" | "resync-required" | "ended";
  dataRevision: number;
};
type Surface = {
  id: string;
  revision: number;
  rootId: string;
  nodes: Record<string, ComponentNode>;
};
type ComponentNode = {
  id: string;
  type: string;
  props: Record<string, unknown>;
  children?: string[];
};
type Binding = { path: string };
```

Example spec:

```json
{
  "id": "revenue",
  "type": "Kpi",
  "props": {
    "label": "Monthly revenue",
    "value": { "path": "/metrics/revenue/value" },
    "unit": "USD"
  }
}
```

Stream events include message.start, text.delta, surface.snapshot, surface.patch, data.patch and message.end. All carry message ID, stream ID and monotonically increasing sequence. Surface mutations declare expected revision. A surface.patch may also carry data operations, applied atomically with its node operations. data.patch may declare an expected data revision. In P0, tool parts arrive through NormalizedMessage snapshots and adapters; a `part.upsert` event is reserved for P1. `stream` tracks transport state separately from `status`: `buffering` while gaps are open, `resync-required` after the gap bound is exceeded (the host restores from an authoritative snapshot), `ended` after message.end. A duplicate event is ignored if payload matches, conflicting duplicates surface diagnostics, stale revisions are rejected, gaps are buffered within a fixed bound or request resync. Batches apply atomically after shape, graph, prop and policy validation. No partially invalid tree is committed. Completed blocks become immutable unless host explicitly revises them; stable node identity and component version preserve compatible local state. Deleted nodes release state. Replay exported events and snapshots with data fixture and catalog version to reconstruct the view. Define reconnect and interrupted-stream states; incomplete content remains readable.

## 11. Interaction and safety

Allow local typed state and declarative transformations from an allowlisted operator set, e.g. select/filter/sum. Do not evaluate arbitrary generated code. Actions are named capabilities explicitly registered by host. Validate arguments against schema and host authorization at dispatch; do not accept model-provided executable URLs, callbacks or arbitrary network requests. Destructive or external actions require host-specific approval policy. Use action IDs to prevent accidental resubmission, expose status and preserve failure feedback. A UI confirmation does not replace server authorization.

Prevent prototype pollution through safe own-property binding resolution and blocked dangerous keys. Sanitize Markdown and diagrams, restrict URL protocols and origins by host policy, avoid remote raw SVG/HTML execution. Bound message length, nodes, depth, children, chart points, patch size and action payloads. Validate placement and accessibility requirements for controls. Host app owns trusted data, permissions and persistence. Diagnostic logs omit sensitive values by default. Optional model planner is server-side; BYOK examples keep credentials on a local or user-controlled backend. No global telemetry opt-in by default.

## 12. Studio and design

Studio is a developer workbench with four spaces: Examples, Playground, Catalog, Diagnostics. Three-pane desktop view contains the editable message/spec, live responsive preview and validation/state inspector. Mobile collapses into tabs. Replay fixture events at configurable speed, test malformed specs, inspect resolved binding and component lifecycle, compare text fallback and rich presentation, export a runnable React example. Include light/dark and branded themes. Build original visual identity with editorial typography, restrained neutrals, precision spacing and accessible accent colors. The showcase chat uses an independent application shell and original visual design.

## 13. Tech stack and deployment

TypeScript, React 18/19, Vite, pnpm workspace, optional Turborepo, Zod or JSON Schema validation, unified/remark/rehype, Radix UI primitives, scoped CSS variables and container queries, Recharts for standard charts, optional D3 for custom visualizations, Mermaid optional, Vitest, Playwright, axe-core, changesets, Storybook or an integrated catalog, Fumadocs/MDX. npm distribution, static docs and Studio on Cloudflare Pages or equivalent free static hosting. React remains a peer dependency; lazy-load charts/diagrams. Avoid requiring Tailwind configuration in the consuming application's build. Verify dependency versions and licenses in implementation. No required database or paid service.

## 14. Evaluation and acceptance

Release metrics are targets to measure on a documented laptop and browser:

| Metric | Target |
|---|---|
| Integration | Three external React developers render first message in 10 minutes or less using docs |
| Core bundle | <= 45 KB gzip for `@parergon/core` plus `@parergon/react` excluding React and lazy subpaths; report `react/markdown` and `react/charts` separately; report actual package sizes |
| Stream responsiveness | p95 event-to-commit under 50 ms for 100-node fixture at 10 events/s, measured at two points and reported separately: reducer commit (validated frame) and React commit |
| Stability | No lost compatible input state across 100 append updates; exact fixture replay |
| Validation | All deliberately invalid fixture schemas rejected or gracefully degraded |
| Accessibility | Zero serious/critical automated axe findings in catalog fixtures, manual keyboard and screen reader checks |
| Data grounding | Every bound displayed value equals host data in golden fixtures; no fabricated structured values |
| Layout | No horizontal overflow at 320/480/768/1200 px for ordinary content; deliberate table/code scrolling |
| Presentation | 60 curated cases, manually labeled suitable modalities, compare to Markdown-only and generic catalog rendering |

Tests cover stream chunk permutations, UTF-8 edge cases, malformed JSON, repeated/out-of-order updates, reconnect, node removal, theme switches, focus retention, hydration, stale actions, large input budgets, hostile URL/data payloads, accessibility and cross-browser rendering. Property-test reducer invariants and bindings. Visual regression fixtures for each theme and width. Benchmark actual rerenders and cumulative layout shift. Separate semantic correctness from visual preference. Gather user feedback with blinded side-by-side examples.

## 15. Milestones (12–16 weeks)

- Weeks 1–2: architecture, package API, Markdown streaming, integration fixtures, visual system.
- Weeks 3–4: schema, registry, renderer, binding resolver, validation and error handling.
- Weeks 5–6: data components, deterministic patterns, responsive layout and theme.
- Weeks 7–8: stream revisions, local state, host actions, accessibility and tests.
- Weeks 9–10: Studio, performance profiling, packaging, docs and integration examples.
- Weeks 11–12: public alpha, external adoption feedback, hardening and versioned npm release.
- Weeks 13–16: optional model planner and protocol adapters, richer catalogue and conformance suites.

No need to delay the alpha for protocol completeness or dozens of speculative components. Ship a coherent message renderer first.

## 16. Budget and adoption

Local development and static fixture playground: ₹0 recurring under applicable free quotas. Optional test API budget ₹0–1,500, no API required for P0. Existing laptop is sufficient. GitHub public repository and standard CI; use fixture tests without paid models. MIT or Apache-2.0 after dependency review. Publish changelog, contribution guide, compatibility matrix, issue templates and transparent benchmarks.

Launch with three integration demos: minimal React chat, AI SDK-based chat and structured analytics app. Seek at least three external integrations. Measure time-to-first-render, npm installs, active integration reports, bug turnaround and compatibility. Do not use stars/downloads as sole quality signal.

Résumé wording after verification: “Designed and published a framework-independent declarative presentation engine and React SDK for streaming AI responses, with typed data bindings, revisioned rendering, interactive state, schema validation and accessible adaptive layouts.” Add measured bundle size, latency and external adoption only after results exist.

## 17. Research and references

- A2UI protocol: https://github.com/a2ui-project/a2ui
- json-render: https://github.com/vercel-labs/json-render
- assistant-ui: https://github.com/assistant-ui/assistant-ui
- CopilotKit: https://github.com/CopilotKit/CopilotKit
- AI SDK: https://ai-sdk.dev/
- RFC 6901: https://www.rfc-editor.org/rfc/rfc6901

The above are technical reference points, not dependencies all required for V1.

## 18. Changelog

- **v1.1 · 14 Dec 2026** (approved PC-1 to PC-9; see `docs/genesis/PRD_CHANGE_PROPOSALS.md`):
  - PC-1 (§14): the core bundle budget excludes lazy subpaths, which are reported separately.
  - PC-2 (§6, §7): basic Form, Checklist and Timeline are P0; advanced variants are P15.
  - PC-3 (§5): the AI SDK snapshot adapter is P0; streaming and protocol adapters stay P1.
  - PC-4 (§10): tool parts arrive via snapshots in P0; `part.upsert` is reserved for P1.
  - PC-5 (§10): the `stream` sub-state is added alongside `status`.
  - PC-6 (§8): the Data Descriptor contract is the Automatic-mode input.
  - PC-7 (§7): `Kpi` naming.
  - PC-8 (§14): p95 is measured at the reducer commit and the React commit.
  - PC-9 (§10): `surface.patch` may carry data operations; `dataRevision` added.
- **v1.0 · 10 Dec 2026**: initial version.

