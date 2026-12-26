# 17. Withheld values, reused frames and refusals that are said

Accepted, 15 December 2026

Independent reviews of the SDK and both sites found the defects below. Each was reproduced before it was fixed; the tests are in `core/test/safety.test.ts`, `react/test/regressions.test.tsx` and `react/test/rerender.test.tsx`.

- **Frames are reused by input identity and structural equality**, not by revision counters, which can repeat after `setMessage` or a resync. A node keeps its reference while what it shows is unchanged, and React skips it.
- **Suppression reaches containers.** A suppressed value is removed from any object or array bound above it, and an aggregate it would change resolves to `suppressed`. Before, binding the parent revealed it.
- **Host values win.** `data` and `annotations` props are laid over the message at render, so a stream cannot replace them. `message.start` is accepted only as a stream's first event and cannot lift a suppression.
- **A surface is checked against the catalog that renders it.** A store made without that registry no longer skips validation.
- **A confirmed action sends what the question showed**, even if the surface was patched while the question was open.
- **`sum` over no numbers is `null`**, not 0: "no price" must not read as "free".
- **Nothing promised goes missing in silence.** `Message.refused` records where a refused surface would have stood. Once the answer ends, the reader sees "Part of this answer could not be shown." there, and a failed component keeps its title and says so.

**Rejected:** following the stream while the reader is at the bottom (keeping the question at the top reads better), and status badges and a chart repeated as a table, which add weight without facts.
