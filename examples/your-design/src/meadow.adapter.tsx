/** Everything it takes to draw any tool's result in Meadow. */
import { createAnswer, formatField, formatNumber, formatPoint, rowsOf } from "@parergon/react/headless";
import { Bars, DataTable, Panel, Stat } from "./meadow.tsx";

export const MeadowAnswer = createAnswer({
  components: {
    Stack: ({ children }) => <div className="m-stack">{children}</div>,
    Card: ({ props, children }) => <Panel heading={props.title}>{children}</Panel>,
    Kpi: ({ props }) => <Stat title={props.label}>{typeof props.value === "number" ? formatNumber(props.value, props.unit) : "Not known"}</Stat>,
    Table: ({ props }) => (
      <DataTable
        heading={props.caption}
        data={rowsOf(props.rows)}
        columns={props.columns.map((c) => ({ accessor: c.key, header: c.label, numeric: c.align === "end", cell: (value) => formatField(c.key, value, c.unit) }))}
      />
    ),
    BarChart: ({ props }) =>
      props.y.map((key, i) => (
        <Bars
          key={key}
          heading={props.y.length > 1 ? `${props.title}: ${props.labels?.[i] ?? key}` : props.title}
          items={rowsOf(props.data).map((row) => ({ name: formatPoint(row[props.x]), amount: Number(row[key] ?? 0), label: formatField(key, row[key], props.unit) }))}
        />
      )),
  },
  Text: ({ text }) => <p className="m-text">{text}</p>,
  Problem: ({ text }) => <p className="m-problem">{text}</p>,
});
