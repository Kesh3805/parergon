# Threat model

**Assets:** host data (may be sensitive), host actions (may be destructive or external), the user's DOM/session, application availability.
**Trust levels:** model output and planner output = untrusted · stream transport = untrusted (may be replayed, reordered or tampered with by a compromised backend) · host code, host data and registered actions = trusted · end user = trusted for their own session, but their input reaches actions.

| # | Threat (STRIDE) | Vector | Control | Phase | Test |
|---|---|---|---|---|---|
| T1 | Tampering: prototype pollution | Binding `/__proto__/x`, data patch to `/constructor/prototype` | Own-property resolution; block `__proto__`, `prototype`, `constructor` segments in reads and patches; objects created with literal syntax only on copy | 1 | `pointer.test.ts`, `bindings.property.test.ts`, `patch.test.ts` |
| T2 | Elevation: script execution | `javascript:` URL in an Image/link prop; raw HTML in Markdown; SVG with script | URL protocol allowlist for declared URL props; global rejection of `javascript:`/`vbscript:`/`data:` (except host-allowed image data) in string props; Markdown → hast whitelist → React elements, no `innerHTML`; no remote SVG | 1 / 2 | `validate.test.ts` |
| T3 | Elevation: arbitrary action | Spec references `deleteAccount` or embeds a callback/URL | Actions referenced by name only; name must be registered; payload validated against host schema at dispatch; host authorizes server-side | 1 (name) / 4 | `validate.test.ts` |
| T4 | Spoofing: fabricated values | Model writes literal `"$4.2M"` into a Kpi value | `requiresBinding` on value props in the registry; planned specs from model origin must bind | 1 | `validate.test.ts` |
| T5 | DoS: resource exhaustion | 1M nodes, deep nesting, huge strings, endless gaps, giant patches | Limits: nodes, depth, children, string length, patch ops, buffered events, text length, chart points | 1 | `validate.test.ts`, `reducer.test.ts` |
| T6 | Tampering: replay/reorder | Old events re-sent to roll back UI | seq monotonicity, revision CAS, finality after end | 1 | `reducer.test.ts` |
| T7 | Information disclosure: diagnostics | Diagnostics forwarded to telemetry include customer data | Diagnostics carry codes, ids and pointers, never values, unless the host enables `includeValues` | 1 | `resolve.test.ts` |
| T8 | Elevation: data exfiltration via media | Image src pointing to an attacker host with data in the query | Media requests disabled unless host enables and resolves references; origin allowlist | 2 | Phase 2 |
| T9 | Repudiation/duplication: double submit | User double-clicks a payment action | Action IDs (idempotency), pending state, host confirmation policy | 4 | Phase 4 |
| T10 | Elevation: planner prompt injection | Tool output instructs the planner to show other users' data | Planner sees a value-free manifest only; bindings resolve against message-scoped data; validator applies regardless of origin | 7 | Phase 7 |
| T11 | Tampering: ReDoS in validation | Pathological strings in URL checks | Linear-time checks (no backtracking regex on untrusted input beyond anchored simple patterns); length limits first | 1 | `validate.test.ts` |
| T12 | Supply chain | Compromised dependency | Zero runtime deps in core; lockfile; minimal deps elsewhere; license and provenance review before release | ongoing | — |

**Explicit non-goals:** Parergon does not authenticate users, authorize actions server-side or protect data the host chooses to pass in. A UI confirmation is never authorization.
