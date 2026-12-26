# 7. Pure reducer + thin store

Accepted

`reduce(state, event, ctx) → { state, diagnostics, changes }` is pure and deterministic. The store adds `subscribe`/`getSnapshot` for `useSyncExternalStore` and does no other work. **Alternatives:** Redux/Zustand/signals.
