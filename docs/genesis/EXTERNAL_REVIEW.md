# External architecture review — 14 Dec 2026

The same design summary (genesis report §5–§9, condensed, with no personal or org details) went to two external reviewers, called Reviewer A and Reviewer B below. Their claims were checked against the PRD and our own reasoning before being adopted; neither is treated as authoritative, and neither review counts as "independently reviewed" in [TRACEABILITY.md](TRACEABILITY.md).

## Dispositions

| # | Finding | Raised by | Disposition | Change |
|---|---|---|---|---|
| R1 | Render-time prop validation breaks atomic commit, makes diagnostics depend on what's mounted, and burns render time | both | **Adopt** | ADR-008 revised: the store computes a **resolved frame** after each commit (bindings resolved, resolved props schema-checked, dirty nodes only). React only reads frames. Invalid *literal* props still reject the commit. |
| R2 | Orphan GC per batch deletes children that arrive before their parent | both | **Adopt** | ADR-005 revised: while the stream is open, detached nodes are **staged** (validated individually, counted in budgets, not rendered). GC runs at `message.end` with a diagnostic. The *reachable* subgraph must always be a strict tree. |
| R3 | Data and surface can tear (layout references a pointer that arrives next event) | both | **Adopt** | `surface.patch` may carry `dataOps` applied in the same atomic commit. Messages track `dataRevision`. `data.patch` accepts optional `baseDataRevision`. Frames record the `dataRevision` they were resolved against. Recorded as PC-9. |
| R4 | Global `javascript:`/`data:` string scan: false positives in prose, misses `\tjavascript:` and `blob:` | both | **Adopt** | Scan removed. Declared URL props are parsed after stripping control characters and whitespace, then checked against a protocol allowlist (default `https:`, `http:`, `mailto:`) and an optional origin allowlist. |
| R5 | Binding host data into URLs exfiltrates it (prompt-injected image src) | Reviewer B | **Adopt** | URL props may not be bound unless the component definition sets `allowBoundUrl` *and* the host's origin allowlist is non-empty. Threat model T8 is now enforced in Phase 1. |
| R6 | Sparse-array OOM via `/items/99999999` | Reviewer B | **Adopt** | RFC 6902 `add` index must be ≤ array length (RFC requirement). Also bounded by `maxArrayLength`. |
| R7 | Standard Schema output may *transform* values and silently alter grounded data | Reviewer A | **Adopt** | Schemas are used as pass/fail only. Renderers receive the resolved host values, never the schema output. |
| R8 | Own-property checks don't stop getters or proxies | Reviewer A | **Adopt (partial)** | Resolution reads only *data* descriptors (accessors → `invalid`). Proxies cannot be detected in JS; documented: host data must be plain JSON-like values. |
| R9 | `revise()` breaks pure replay | Reviewer B | **Adopt** | Host revisions are recorded as `host.revise` entries in the replay log and re-applied through the same reducer. |
| R10 | `resync-required` is a state, not a protocol | Reviewer A | **Adopt** | `store.resync(messageId, snapshot, nextSeq)`: the host supplies an authoritative snapshot, the buffer is cleared and the sequence restarts at `nextSeq`. Documented in protocol notes. |
| R11 | Canonical-JSON dedupe costs CPU on every event | Reviewer B | **Adopt (modified)** | Dedupe is a **PRD requirement** (§10), so it stays. Cost moves off the hot path: the window keeps references to applied events, and canonical comparison runs only when a duplicate seq actually arrives. |
| R12 | Pointer grounding guarantees provenance, not truthfulness: a model can label `/revenue` "Net profit" | both | **Adopt as Phase 3 design input** | Registry gains `requiresBinding` (already planned) and Data Descriptors supply host-approved labels and units. Model-authored labels are marked `origin: "authored"` in the frame so the catalog can style or announce them. Threat model T4b added. |
| R13 | Action argument injection (model passes literal `id: "admin"`) | Reviewer B | **Adopt, Phase 4** | Action payload fields are classified *bound* (from host data) vs *literal*. The action schema can require binding per field. Threat model T3 updated. |
| R14 | Array-index bindings are unstable under insert/delete | Reviewer A | **Note** | Guidance: prefer keyed objects. Phase 3 descriptors may declare a key field. |
| R15 | Cut Automatic mode from the alpha | Reviewer B | **Reject** | Automatic mode is a P0 product requirement and the main differentiator (PRD §5, P05). Not ours to cut. |
| R16 | Cut incremental surface patches; snapshots only | Reviewer A | **Reject** | `surface.patch` is in PRD §10. Note: the reducer treats snapshot as the primary path and patch as an optimisation. Both are tested. |
| R17 | Core target should be under 15 KB, not 45 KB | Reviewer B | **Adopt as internal stretch budget** | The PRD target stays at 45 KB. An internal budget of ≤15 KB gzip for core is tracked by `pnpm size`. |
| R18 | Measure transaction→validated-frame separately from paint | Reviewer A | Already planned (PC-8) | — |
