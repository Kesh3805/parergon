# 22. One card, one story, and sources in the host's words

Accepted, 16 December 2026

**Context.** After [ADR-021](021-panels-and-motion.md) an answer was still a pile of small panels: controls, three figures and a chart each in their own. The references that read best put one complete thought on one card.

**Look.** Panels are white in light themes, so they need a tinted page to stand on; the host owns that page, and a hairline ring keeps them visible on a white one. Inside a card or a form nothing has a box of its own: figures, key-values and charts are parted by space. A figure placed directly in a card leads it. Controls grouped in a card sit in a shallow tray. A line chart on its own leads with its latest reading; beside a KPI it stays quiet, so two figures never compete. Bar charts have no latest value and get no headline.

**Sources.** `DataDescriptor.provenance` (`source`, `asOf`) existed but was never shown. A figure bound inside a described structure now shows it, in every mode. The closest descriptor decides. A source shared by the whole surface is said once; in a card that mixes sources, each names its figures. An undeclared figure says nothing, and no neighbour's source is lent to it. A source is only ever read from the host's descriptors, never from the message.

**Limits.** The line says what the host declared; Parergon does not check that it is true. It does not cover numbers a model writes in prose or in a label. There is no way yet to open the query or the steps behind a figure. OpenUI merged a feature of that kind in November 2026 (PR 1544), so showing provenance is not unique to Parergon.

**Rejected or deferred.** An area fill under lines. A source badge on every figure: noise. A `headline` prop for the model: the chart type already decides. Click to inspect, segmented switches and a confirmation state for forms: later.

**Cost.** The initial bundle went from 40.60 to 41.38 KB gzip, of 45. Without descriptors that name a source, no plan is built.
