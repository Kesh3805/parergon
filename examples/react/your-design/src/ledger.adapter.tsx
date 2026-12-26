/** Everything it takes to draw any tool's result in Ledger. It has no bar chart, so bars are shown in its grid. */
import { createAnswer, formatField, formatNumber, formatPoint, rowsOf } from "@parergon/react/headless";
import { Grid, Plot, Tile } from "./ledger.tsx";

export const LedgerAnswer = createAnswer({
  components: {
    Stack: ({ children }) => <div className="l-stack">{children}</div>,
    Kpi: ({ props }) => <Tile caption={props.label} figure={typeof props.value === "number" ? formatNumber(props.value, props.unit) : "n/a"} />,
    Table: ({ props }) => (
      <Grid
        title={props.caption}
        rowData={rowsOf(props.rows)}
        columnDefs={props.columns.map((c) => ({ field: c.key, headerName: c.label, ...(c.align === "end" ? { type: "number" as const } : {}), valueFormatter: ({ value }) => formatField(c.key, value, c.unit) }))}
      />
    ),
    LineChart: ({ props }) => (
      <Plot
        title={props.title}
        series={props.y.map((key, i) => ({
          id: props.labels?.[i] ?? key,
          points: rowsOf(props.data).map((row) => ({ t: formatPoint(row[props.x]), v: typeof row[key] === "number" ? row[key] : null, said: formatField(key, row[key], props.unit) })),
        }))}
      />
    ),
  },
  Text: ({ text }) => <p className="l-text">{text}</p>,
  Problem: ({ text }) => <p className="l-text">{text}</p>,
});
