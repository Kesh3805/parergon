import { describeData } from "@parergon/react/describe";
import { createAnswer, formatCell, formatField, formatNumber, formatPoint, rowsOf } from "@parergon/react/headless";

const Answer = createAnswer({
  components: {
    Table: ({ props }) => (
      <table>
        <caption>{props.caption}</caption>
        <thead>
          <tr>{props.columns.map((c) => <th key={c.key} data-align={c.align}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rowsOf(props.rows).map((row, i) => (
            <tr key={i}>{props.columns.map((c) => <td key={c.key} data-align={c.align}>{formatField(c.key, row[c.key], c.unit)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    ),
    Kpi: ({ props }) => (
      <p className="metric">
        {props.label} <strong>{formatCell(props.value, props.unit)}</strong>
      </p>
    ),
    LineChart: ({ props }) => {
      const rows = rowsOf(props.data);
      const top = Math.max(...rows.map((row) => Number(row[props.y[0]!])));
      return (
        <ol className="columns" aria-label={props.title}>
          {rows.map((row, i) => {
            const value = Number(row[props.y[0]!]);
            return (
              <li key={i}>
                <b>{formatNumber(value, props.unit, true)}</b> <i style={{ height: `${(value / top) * 140}px` }} /> <span>{formatPoint(row[props.x])}</span>
              </li>
            );
          })}
        </ol>
      );
    },
  },
});

const result = {
  revenue_usd: 1303000,
  months: [
    { month: "2026-04", revenue_usd: 398000 },
    { month: "2026-05", revenue_usd: 421000 },
    { month: "2026-06", revenue_usd: 484000 },
  ],
  invoices: [
    { customer: "Harbor Foods", due_date: "2026-07-04", amount_usd: 18400 },
    { customer: "Lind & Co", due_date: "2026-07-11", amount_usd: 9250 },
  ],
};

export default function OwnDesign() {
  return (
    <div className="house">
      <Answer message="June was the best month of the quarter." data={result} descriptors={describeData(result)} />
    </div>
  );
}
