# 4. Standard Schema for component props; hand-written guards for the protocol

Accepted, 14 December 2026

The protocol schema is fixed and internal, so hand-written guards are smallest and fastest and give precise diagnostics. Component prop schemas are author-supplied, so core accepts any `StandardSchemaV1` (Zod 4, Valibot 1, ArkType) and **requires synchronous validation**: an async result is a registry error, because commits must be atomic and synchronous. **Alternatives:** Zod in core (bundle cost on every consumer; couples the ecosystem); JSON Schema + Ajv (Ajv compiles with `new Function`, which conflicts with strict CSP and with our no-eval stance). JSON Schema *export* for planners is provided later via each library's own converter.
