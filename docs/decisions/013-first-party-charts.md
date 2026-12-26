# 13. Charts: first-party SVG

Accepted, 14 December 2026

Line, Bar, Donut and Sparkline are small first-party SVG components in `@parergon/react` (`src/charts`), not Recharts. **Why:** the whole initial bundle (core + react, React excluded) measures 30 KB gzip, with no chart dependency; every chart is deterministic (SSR-safe), has a computed text summary (`role="img"` label) and a data-table fallback, and falls back to the table over 500 points or more series than colours. **Palette:** six categorical slots per theme, checked by script (lightness band, chroma floor, CVD and normal-vision separation, 3:1 contrast). The light teal initially failed the chroma floor and the whole dark set failed the dark lightness band; both were replaced and now pass every check. Colours are assigned in fixed order and never cycled; legends appear for 2+ series. **Not done:** hover tooltips/crosshair and per-point keyboard focus. **Revisit if** hosts need zoom, brushing or very large series.
