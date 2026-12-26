# 8. Commit validation + resolved frames

Accepted, 14 December 2026

**Commit** checks shape, registered type, literal-only props against the schema, binding placement, action names, URLs and budgets. Failure rejects the batch. **After each commit** (and each data change), the store derives a **resolved frame**: for every *reachable, dirty* node, bindings are resolved and resolved props are checked against the schema. The node gets `status: "ok" | "pending" | "degraded"` deterministically, independent of React. Renderers only read frames. Schemas are pass/fail: renderers get the host values, never schema-transformed output. *Superseded design:* validating at render time (rejected: violates atomicity, depends on what's mounted, costs render time).
