# 24. Less work per update, and shadows Safari can draw

Accepted, 16 December 2026

**Context.** With the CPU slowed 4x, updates missed the 50 ms limit. In CI, WebKit could not keep up with ten updates a second and sometimes failed the run.

**Shadows.** Streams that switched off one group of styles at a time found the cause in WebKit: a 2 px blur beside the hairline ring, redrawn for every card below text that grows. It is now a crisp 1 px edge. The wide soft shadow stays, because on its own it cost nothing to speak of.

**Engine.** A component is resolved again only if what its pointers read has changed. The comparison uses data before redaction, because a withheld value that changes can decide whether a total may be shown; a test fails if it does not. Defaults are collected from controls only, and what changed below a component is worked out once per update.

**Measured honestly.** Those engine changes did not move the p95 beyond noise. Most of the fall in that number came from the benchmark: it gave the store and the page two catalogs, so each surface was checked and resolved twice. It now shares one, as the docs tell people to.

**Tried and dropped.** A layer for each card (`will-change`), and smaller blurs: no faster in WebKit.

**Lost and found (25 Dec 2026).** Two days later a design pass put the 2 px blur back and added a third blurred layer, and nothing failed. Drawn tall and at twice the density, WebKit then kept up 4 updates a second of 10, with single updates taking 700 ms. When a digit rolls at the top while a chart changes below, it redraws every card between them, so what counts is the price of one card. A card's shadow now has one blur, tuned to look as the three did, and `packages/react/test/shadows.test.ts` holds it there: about 330 ms, and 8 updates a second. Steps without any blur were faster still, but showed as a second outline.
