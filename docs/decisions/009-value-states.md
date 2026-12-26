# 9. Value states via annotations

Accepted, 14 December 2026

Resolution yields `present | null | missing | loading | suppressed | invalid`. `loading` and `suppressed` come from host annotations `{ [pointer]: "loading" | "suppressed" }`, applied to that pointer and its descendants, with the longest prefix winning. `0`, `false` and `""` are always `present`.

**Amendment (14 Dec 2026):** `loading` annotations were sticky: a value marked loading at `message.start` stayed "pending" after a `data.patch` delivered it, and forever after `message.end`. Now (a) a data op (in `data.patch` or `surface.patch.dataOps`) that writes at, above or below an annotated pointer clears that pointer's `loading` annotation; `test` ops write nothing; and (b) `message.end` clears any remaining `loading` annotations, so a value that never arrived resolves from data (typically `missing`, shown as "Not available") instead of loading forever. `suppressed` is a policy decision and is never cleared by data or finality. Covered by `test/reducer.test.ts` ("value-state annotations over a stream"); the analytics fixture had encoded the bug (it expected the delivered `users` KPI to stay `pending`); its expectation is now `ok` with the delivered value.
