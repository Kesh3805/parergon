# 2. Few packages, subpath exports

Accepted

`@parergon/core` (framework-free) and `@parergon/react`. Layers (protocol, runtime, catalog, markdown, charts, adapters) are subpaths. **Alternative:** 9 packages. Rejected for now: version-skew and release overhead without a consumer needing them independently. **Trigger to split:** a standalone consumer (non-JS implementation, server planner) or a dependency that can't be optional.

**Since then.** Markdown, Angular and the shared cards became packages of their own, so there are five ([ADR-058](058-angular-in-the-alpha.md)).
