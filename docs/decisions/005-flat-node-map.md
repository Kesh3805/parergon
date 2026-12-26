# 5. Flat node map, strict tree

Accepted

Surfaces are `{ id, revision, rootId, nodes: Record<id, node> }`, isomorphic to A2UI's adjacency list. A node has at most one parent, cycles are rejected and the root has no parent. While the stream is open, unreachable nodes are **staged**: validated individually and counted in budgets, but not rendered. A later batch may attach them. At `message.end`, remaining orphans are removed with a `surface.orphan-removed` warning. The reachable subgraph must be a strict tree at every commit. **Why a strict tree:** local state, focus and accessibility tree identity all need a unique path per node. **Alternative:** DAG sharing (rejected: ambiguous state ownership).
