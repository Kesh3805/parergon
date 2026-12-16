"use client";
/**
 * Question: what would it take? Data: figures that multiply to a result. The reader moves them; the sum is fixed, and
 * is written out below, so nothing a model wrote is ever run. Only the reader's own change is remembered.
 */
import { useState } from "react";
import { formatNumber, stateOf, STATE_LABEL } from "../catalog/format.js";
import { signed, Turn } from "./plot.js";
import { How, isNumber, Panel, tidy, type P } from "./shared.js";

const MAX_FACTORS = 4;
/** How far each can be moved either way, in hundredths of what it is today. */
const FAR = 50;
const escaped = (key: string) => key.replace(/~/g, "~0").replace(/\//g, "~1");
/** What a figure stands for when it is multiplied: 4% is 0.04, and 1250 cents are 12.5. */
const worth = (v: number, unit: string | undefined) => (unit === "%" || unit?.endsWith("/100") ? v / 100 : v);

interface WhatIfProps {
  readonly title: string;
  readonly factors?: Readonly<Record<string, unknown>>;
  readonly units?: Readonly<Record<string, string>>;
  readonly less?: number | null;
  readonly lessLabel?: string;
  readonly unit?: string;
}

export function WhatIf({ props, node, idPrefix }: P<WhatIfProps>) {
  const [moved, setMoved] = useState<Readonly<Record<string, number>>>({});
  const unit = props.unit?.replace(/\/100$/, "");
  const asked = node.source.props["factors"];
  const names = typeof asked === "object" && asked !== null ? Object.keys(asked).slice(0, MAX_FACTORS) : [];
  const factors = names.map((name) => ({ name, unit: props.units?.[name], today: props.factors?.[name], state: stateOf(node, `/factors/${escaped(name)}`) }));
  const takes = node.source.props["less"] !== undefined;
  const lessLabel = props.lessLabel ?? "Fixed costs";
  const gone = [...factors, ...(takes ? [{ name: lessLabel, today: props.less, state: stateOf(node, "/less") }] : [])].find((f) => f.state !== "present" || !isNumber(f.today));
  if (names.length === 0 || gone) {
    return (
      <Panel kind="whatif" title={props.title} idPrefix={idPrefix}>
        <p className="prg-value-state">{gone ? `${gone.name}: ${gone.state === "present" ? STATE_LABEL.null : STATE_LABEL[gone.state]}` : "Nothing to change"}</p>
      </Panel>
    );
  }
  const off = isNumber(props.less) ? worth(props.less, props.unit) : 0;
  // A count stays whole: no one is 0.4 of a visitor.
  const counted = (f: (typeof factors)[number]) => Number.isInteger(f.today) && f.unit !== "%" && Math.abs(f.today as number) >= 20;
  const moves = (f: (typeof factors)[number], by: number) => {
    const to = (f.today as number) * (1 + by / 100);
    return by === 0 ? (f.today as number) : counted(f) ? Math.round(to) : tidy(Number(to.toPrecision(4)));
  };
  const result = (by: (name: string) => number) => {
    const made = factors.reduce((n, f) => n * worth(moves(f, by(f.name)), f.unit), 1) - off;
    return tidy(Math.abs(made) >= 1000 ? Math.round(made) : Number(made.toFixed(2)));
  };
  const before = result(() => 0);
  const now = result((name) => moved[name] ?? 0);
  const changed = factors.some((f) => (moved[f.name] ?? 0) !== 0);
  const gap = signed(tidy(now - before), unit);
  return (
    <Panel
      kind="whatif"
      title={props.title}
      idPrefix={idPrefix}
      aside={
        <button type="button" className="prg-x-pill" aria-disabled={!changed || undefined} onClick={() => setMoved({})}>
          Back to today
        </button>
      }
    >
      <p className="prg-whatif-said" aria-hidden="true">
        <strong>
          <bdi>{formatNumber(now, unit)}</bdi>
        </strong>{" "}
        <span>
          {changed ? (
            <>
              <bdi>{gap}</bdi> on today’s <bdi>{formatNumber(before, unit)}</bdi>
            </>
          ) : (
            "today"
          )}
        </span>
      </p>
      <p className="prg-sr" role="status">
        {changed ? `${formatNumber(now, unit)}, ${gap} on today's ${formatNumber(before, unit)}` : `${formatNumber(now, unit)} today`}
      </p>
      <div className="prg-whatif-turns">
        {factors.map((f) => {
          const by = moved[f.name] ?? 0;
          const said = formatNumber(moves(f, by), f.unit);
          return (
            <Turn
              key={f.name}
              name={f.name}
              value={by}
              min={-FAR}
              max={FAR}
              step={1}
              said={by === 0 ? `${said}, as it is today` : `${said}, ${signed(by, "%")}`}
              shown={
                <>
                  {by === 0 ? null : <small>{signed(by, "%")}</small>} <bdi>{said}</bdi>
                </>
              }
              onChange={(v) => setMoved((m) => ({ ...m, [f.name]: v }))}
            />
          );
        })}
      </div>
      <p className="prg-x-note">
        {names.join(" × ")}
        {takes ? (
          <>
            {" − "}
            {lessLabel}, <bdi>{formatNumber(off, unit)}</bdi>
          </>
        ) : null}
        . Nothing else is assumed to change.
      </p>
      <How>
        {[
          <><bdi>{[factors.map((f) => formatNumber(moves(f, moved[f.name] ?? 0), f.unit)).join(" × "), takes ? formatNumber(off, unit) : ""].filter(Boolean).join(" − ")}</bdi> = <bdi>{formatNumber(now, unit)}</bdi></>,
          factors.length > 1 ? "Each is moved by itself. In life one often moves another: a higher price may mean fewer buyers." : null,
        ]}
      </How>
    </Panel>
  );
}
