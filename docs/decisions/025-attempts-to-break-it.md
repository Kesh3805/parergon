# 25. What trying to break it changed

Accepted, 16 December 2026

**Context.** Five separate reviews tried to break the engine, the design, the motion, the docs, and the sites on phones and with access tools. Each defect was reproduced before it was fixed.

**Withheld values could be worked out.** A filter, sort or limit on a withheld field showed which rows had it. Such a result is now withheld too. Marks belong to a position, so they now move with their rows when a patch adds or removes others.

**An agent could read host data back.** An A2UI event or link could carry a pointer to it. Pointers are refused in both.

**Right to left was broken in every production build, and tests did not see it.** The bundler rewrote `:dir(rtl)` as a list of languages. The styles now use `[dir="rtl"]`.

**A figure never breaks over two lines.** It shrinks until it fits. The earlier wrap was deliberate, so that nothing overflowed; half a number reads as another number, which is worse.

**API.** `record` is off by default, because the log grew without limit. The brand checker is an entry of its own. Figures lead an automatic answer. Refusals in a stream reach the provider's `onDiagnostic`.

**Kept.** A plan is accepted whole or not at all. One review asked for single bad components to be dropped; a reader would then see a layout nobody planned. The docs had promised otherwise and were corrected.

**Reasons.** Where a chart falls back to a table, it now says why.
