/** Meadow: a design system that knows nothing of Parergon. Soft, large and calm. */
import type { ReactNode } from "react";

export const Panel = ({ heading, children }: { heading?: string | undefined; children: ReactNode }) => (
  <section className="m-panel">
    {heading ? <h3>{heading}</h3> : null}
    {children}
  </section>
);
export const Stat = ({ title, children }: { title: string; children: ReactNode }) => (
  <dl className="m-stat">
    <dt>{title}</dt>
    <dd>{children}</dd>
  </dl>
);
export interface DataTableColumn { accessor: string; header: string; numeric?: boolean; cell: (value: unknown) => ReactNode }
export const DataTable = ({ heading, columns, data }: { heading: string; columns: DataTableColumn[]; data: Record<string, unknown>[] }) => (
  <Panel>
    <div className="m-scroll" tabIndex={0} role="group" aria-label={heading}>
      <table>
        <caption>{heading}</caption>
        <thead>
          <tr>{columns.map((c) => <th key={c.accessor} scope="col" className={c.numeric ? "num" : undefined}>{c.header}</th>)}</tr>
        </thead>
        <tbody>
          {data.map((row, i) => <tr key={i}>{columns.map((c) => <td key={c.accessor} className={c.numeric ? "num" : undefined}>{c.cell(row[c.accessor])}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  </Panel>
);
export const Bars = ({ heading, items }: { heading: string; items: { name: string; amount: number; label: string }[] }) => {
  const most = Math.max(...items.map((i) => Math.abs(i.amount)), 0) || 1;
  return (
    <Panel heading={heading}>
      <ul className="m-bars">
        {items.map((i, n) => (
          <li key={n}>
            <span>{i.name}</span>
            <b>{i.label}</b>
            <i style={{ width: `${(Math.abs(i.amount) / most) * 100}%` }} />
          </li>
        ))}
      </ul>
    </Panel>
  );
};
