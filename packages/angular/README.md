# @parergon/angular

Show AI answers as figures, tables and callouts in Angular. The model picks the components, and your app supplies every figure.

It is new and smaller than `@parergon/react`. It draws Heading, Text, Callout, Stack, Row, Grid, Card, Section, Divider, Kpi, Table, KeyValue, Progress, LineChart, BarChart, DonutChart and Sparkline, and text as Markdown (from `@parergon/markdown`, sanitized, never set as HTML). The chart workspace, controls, actions, the grid and the workspace are not drawn yet. Messages are checked by the same definitions React uses (`@parergon/core/catalog`).

```ts
import { ParergonMessage } from "@parergon/angular";
import "@parergon/angular/styles.css";
```

```html
<parergon-message [message]="answer" [data]="figures" />
```

Needs Angular 22. Docs: https://parergon.ostriumlabs.org/docs/angular/

Apache-2.0.
