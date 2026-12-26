# 21. Soft nested panels, and motion that answers events

Accepted, 16 December 2026

**Context.** An audit of the 31 components there were then found the cards slow to respond and alike: KPI, form, card, code and callout were one outlined box, figures were the lightest text on their card, gridlines were as strong as the data, and controls did not respond to a pointer. ReUI, Tremor and shadcn/ui were studied as references.

**Look.** One material: every set of data is a soft panel with a hairline ring and a low shadow. Things of one kind share a panel as connected cells, round outside and tight inside: figures, key-values. Corners nest (18px panel, 12px control, 6px cell), and all follow the brand's `radius`. A panel never sits in a panel: inside a card or a form, contents lie flat. *Charts* give the space to the data: few gridlines, one end point, values on the bars when they fit, bars round at the data end and square on the baseline, and the reading in the header instead of a tooltip. *Tabs* are a pill that slides. Controls are 36px high for a mouse and 44px for a finger.

**Tried first, and rejected in review.** Figures, charts and tables open on the page between hairlines, with square corners. Alignment and type were right, but it read as an old enterprise report. The brand presets had radii of 0, 14, 8 and 2px; they are now 20, 24, 16 and 10.

**A change is shown, not judged.** Up was always green, so a rising cost looked good. The colour now comes only from `goodWhen` in the spec; without it a change is neutral.

**Motion.** Three kinds: arriving ([ADR-019](019-arrival-motion.md)), changing and touching. Each answers one event, never a render. A new figure rolls only its changed digits; values that change faster than they can be read are replaced at once. Rows that join fade in; rows that move do not animate. Motion lives outside React's tree (Web Animations, or an overlay that removes itself), so it renders nothing twice and leaves the DOM a fresh render would give.

**Rejected.** Adopting a component library: each needs Tailwind or a large dependency inside someone else's page. The Motion library: nothing here needs it. Interpolated counters: they show figures that never existed. Area fills and gradients under lines: decoration. Animated sorting.

**Cost.** The initial bundle went from 38.79 to 40.60 KB gzip, of 45. Commit p95 was 5.1 ms (5.4 before) with the new components and motion, measured on a quiet machine before the panels were rounded. The rounded stylesheet was compared with the old one on a busy machine, two runs each with the CPU slowed 4x: p95 48 and 68 ms against 130 and 80, so it is not slower, but the 50 ms bar needs a quiet rerun. That rerun came with [ADR-022](022-one-card-one-story.md): p95 33.2 ms.
