# 23. Controls with a feel, seven more components, and docs that run

Accepted, 16 December 2026

**Context.** Review found the dropdown square, the slider jumping in steps of five, and too few components that respond. There were no docs pages at all.

**Components.** Added `Segmented`, `Switch`, `Stepper`, `Choices`, `Ranking`, `Gauge` and `Steps` (38 in all). Figures in `Ranking` and `Gauge`, the gauge maximum included, must be bound, as in `Kpi`.

**Motion.** A slider follows the pointer freely and settles on the nearest real step when released; only real steps are ever reported. Pills slide, and rows travel to their new places. Each is short, eased without overshoot, can be interrupted, and is off with reduced motion. Digits roll only where they changed and never count through values that were not real.

**Docs.** `apps/docs` is written in Markdown and drawn to static HTML by the same React components at build time. Each example is one file: the page shows its source and runs it, so the two cannot differ. Component pages are generated from the catalog's own definitions. The build fails on a broken link or heading. No docs framework was added: the pages need one small Markdown reader and a highlighter, and a framework would have brought its own look.

**Limits.** The ends of a `Slider` or `Stepper`, and every label, unit and option, are words and numbers the plan's author wrote; nothing ties them to host data. The prompt helper in the docs is not measured with any model.

**Cost.** The initial bundle is 44.99 KB gzip of 45. The next component has to make room first or load on demand.
