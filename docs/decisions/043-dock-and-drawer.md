# 43. The dock and the drawer: artifacts kept beside the conversation

Accepted, 21 December 2026

**Context.** In a chat, a generated artifact scrolls away with its turn. What is wanted is an inspectable object with a lifecycle (created, hydrated, inspectable, pinned, compared, exported), where pinning keeps identity and lineage and a pin says whether it is current, historical or a stale snapshot; and for a drawer sized by ResizeObserver and ordinary layout, never by a View Transition finishing.

**Decision.** Core (`@parergon/core/runs`): a `Pin` is a copy of one hydrated revision under its identity (`runId/artifactId`) with its lineage; pinning again replaces the copy in place; at most 24 pins. `freshness(pin, live)` is current (same revision live), stale (a newer revision live) or historical (nothing live: a restored or closed conversation). `serializeDock`/`hydrateDock`: a dock that comes back is untrusted, every pin is checked and its surface validated again, and a pin that fails is dropped with a diagnostic. React (`@parergon/react/runs`): `ParergonWorkspace` (controlled or not) gives every hydrated artifact Pin and Open, shows the dock above the conversation, and opens the drawer as a layout column so the conversation narrows instead of being covered. The drawer has Explore, Data & lineage (source, as of, rows, revisions, the query shown and never run, the data) and Compare (two pins, or a pinned revision beside the live one, with differences of source and time said in words). Escape closes it and returns focus; its edge is a separator for pointer and keys. When the workspace is too narrow for both, measured on the workspace itself, the drawer is a sheet from the bottom. It enters with a CSS transition that never decides its size; reduced motion is instant.

**Export and promote (built).** Download JSON writes the artifact as data with its lineage and revision (`exportArtifact`); promote is the host's `onPromote`, named by `promoteLabel`, and absent without it. Neither sends anything anywhere.

**Not chosen.** Comparing values; View Transitions.

**Not measured.** Whether readers find Pin. The drawer on a slow phone.
