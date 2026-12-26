# 10. Duplicate detection by canonical fingerprint window

Accepted

The store keeps *references* to the last `limits.dedupeWindow` applied events per stream. Canonical JSON comparison runs only when a duplicate seq arrives, so the hot path stays cheap. A re-delivered seq inside the window is compared: equal → no-op, unequal → `stream.duplicate-conflict`. Outside the window → `stream.stale-event` (info), ignored.
