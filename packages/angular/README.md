# @parergon/angular

Show AI answers as figures, tables and callouts in Angular. The model picks the components, and your app supplies every figure.

It is new and smaller than `@parergon/react`. It draws:

- words and layout: Heading, Text, Callout, Stack, Row, Grid, Card, Section, Divider, Tabs, Accordion
- figures: Kpi, Table, KeyValue, Progress, Ranking, Gauge, Steps, Calculation, LineChart, BarChart, DonutChart, Sparkline
- controls: Select, Segmented, Choices, Slider, Stepper, TextField, Checkbox, Switch
- actions your app registers: Button, Form

Text is Markdown (from `@parergon/markdown`, sanitized, never set as HTML). A control writes local state, and tables, charts and calculations bound to it follow. A Table or Ranking with a `selectKey` lets the reader pick a row, and charts with the same `selectKey` mark it. CodeBlock, Citation, Image, Checklist, Timeline, the chart workspace, the grid and the workspace are not drawn yet. Messages are checked by the same definitions React uses (`@parergon/core/catalog`).

```ts
import { ParergonMessage } from "@parergon/angular";
import "@parergon/angular/styles.css";
```

```html
<parergon-message [message]="answer" [data]="figures" [actions]="actions" />
```

Needs Angular 22. Docs: https://parergon.ostriumlabs.org/docs/angular/

Apache-2.0.
