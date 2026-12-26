# 39. Runs: places held for artifacts, every attempt kept, snapshots that are checked again

Accepted, 18 December 2026

**Context.** Artifacts appeared late and apart from the prose that introduced them, a retried step hid its failure, and a reload replayed every event.

**Decision.** A run is told by its own events beside the message stream, in its own `seq`, reduced by a pure function like messages are. An artifact is reserved with the size it will have, then hydrated with a surface, host data and lineage. Each revision must be newer than the one before. Prose places artifacts with `[[artifact:<id>]]`. A step keeps every attempt, and success after a failure is `recovered`. A reset forgets the turn it threw away. The end turns a place still waiting into `missing`. A snapshot holds what a reader sees and the last `seq`. It is checked again when it comes back, and resuming from it ends where a full replay ends. Typed artifacts (metric, series, table) compile into ordinary surfaces, so they pass the same checks.

**Why apart from messages.** Message and run events have different owners. Prose comes from the model; artifacts come from the host's tools. Keeping them apart also keeps the first load where it was: `@parergon/core/runs` and `@parergon/react/runs` load only when used.

**Not chosen.** Durable Objects, SSE versus WebTransport, Workers: transport and deployment choices, left to the host. A fourth rendering mode: typed artifacts become surfaces instead.

**Not measured.** CLS over a recorded run in a browser. A real model writing anchors.
