/** Ledger: another design system, for people who read figures all day. Dense, dark and small. */
export const Tile = ({ caption, figure }: { caption: string; figure: string }) => (
  <div className="l-tile">
    <output>{figure}</output>
    <small>{caption}</small>
  </div>
);
export interface ColumnDef { field: string; headerName: string; type?: "number"; valueFormatter: (params: { value: unknown }) => string }
export const Grid = ({ title, columnDefs, rowData }: { title: string; columnDefs: ColumnDef[]; rowData: Record<string, unknown>[] }) => (
  <div className="l-grid" tabIndex={0} role="group" aria-label={title}>
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>{columnDefs.map((c) => <th key={c.field} scope="col" data-type={c.type}>{c.headerName}</th>)}</tr>
      </thead>
      <tbody>
        {rowData.map((row, i) => <tr key={i}>{columnDefs.map((c) => <td key={c.field} data-type={c.type}>{c.valueFormatter({ value: row[c.field] })}</td>)}</tr>)}
      </tbody>
    </table>
  </div>
);
export interface Series { id: string; points: { t: string; v: number | null; said: string }[] }
/** One line for each series, drawn from its lowest to its highest value, which are written beside it. */
export const Plot = ({ title, series }: { title: string; series: Series[] }) => (
  <div className="l-plot">
    <h3>{title}</h3>
    {series.map(({ id, points }) => {
      const known = points.filter((p): p is typeof p & { v: number } => p.v !== null);
      if (known.length === 0) return <p key={id}>{id}: no values</p>;
      const low = known.reduce((a, b) => (b.v < a.v ? b : a));
      const high = known.reduce((a, b) => (b.v > a.v ? b : a));
      const at = (p: { v: number }, i: number) => `${(i / Math.max(points.length - 1, 1)) * 300},${64 - ((p.v - low.v) / (high.v - low.v || 1)) * 56}`;
      const line = points.reduce((d, p, i) => (p.v === null ? d : `${d}${i > 0 && points[i - 1]!.v !== null ? "L" : "M"}${at(p as { v: number }, i)}`), "");
      return (
        <figure key={id}>
          <svg viewBox="0 0 300 72" preserveAspectRatio="none" role="img" aria-label={`${id}: ${points.map((p) => `${p.t} ${p.said}`).join(", ")}`}>
            <path d={line} />
          </svg>
          <figcaption>
            <span>{points[0]!.t} to {points.at(-1)!.t}</span>
            <span>Low {low.said}</span>
            <b>High {high.said}, {high.t}</b>
          </figcaption>
        </figure>
      );
    })}
  </div>
);
