/**
 * Where one part of an answer came from: the host's rows, what the plan did to them, and what is shown.
 * Every line is worked out by the engine's own pointer, pipe and frame code; nothing here is written ahead.
 */
import { applyPipe, resolvePointer, type Frame, type FrameNode, type PipeOp } from "@parergon/core";
import type { ReactNode } from "react";
import { formatNumber } from "./format.js";
import { at, preview, type Model, type Selection } from "./model.js";

type Row = { readonly [key: string]: unknown };
type Pipe = readonly PipeOp[];

const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const MAX_ROWS = 8;
const MAX_COLUMNS = 4;

/** Words as words, anything else as JSON. */
export const plain = (value: unknown, max: number): string => (typeof value === "string" && value.length <= max ? value : preview(value, max));

/** What a node is called where a reader sees it. */
export function nameOf(node: FrameNode): string | undefined {
  const bound = node.bindings.map((b) => at(node.props, b.propPointer));
  const fields = new Set(bound.flatMap((v) => (Array.isArray(v) && isRow(v[0]) ? Object.keys(v[0]) : [])));
  // A chart's "label" can be the name of a field to label by, which is not a name for the chart.
  const own = ["title", "label", "caption"].map((k) => node.props[k]).find((v) => typeof v === "string" && !fields.has(v));
  if (own !== undefined) return own as string;
  for (const v of bound) if (isRow(v)) for (const k of ["title", "goal", "name", "label"]) if (typeof v[k] === "string") return v[k] as string;
  return undefined;
}

const pipeOf = (node: FrameNode, propPointer: string): Pipe => {
  const binding = at(node.source.props, propPointer) as { pipe?: Pipe } | undefined;
  return Array.isArray(binding?.pipe) ? binding.pipe : [];
};

const unitOf = (node: FrameNode): string | undefined => (typeof node.source.props["unit"] === "string" ? (node.source.props["unit"] as string) : undefined);

/** A bound value the way a list can show it: a figure as the component writes it, rows as how many. */
export function shownAs(node: FrameNode): string | undefined {
  const b = node.bindings[0];
  if (!b || b.state !== "present") return undefined;
  const value = at(node.props, b.propPointer);
  if (typeof value === "number") return formatNumber(value, unitOf(node));
  if (Array.isArray(value)) return `${value.length} ${value.length === 1 ? "row" : "rows"}`;
  return typeof value === "string" ? value : undefined;
}

/** The part an answer opens on: a figure worked out from rows says most, then anything bound. */
export function opensOn(frames: readonly Frame[]): Selection | undefined {
  let best: { readonly score: number; readonly s: Selection } | undefined;
  for (const frame of frames)
    for (const node of Object.values(frame.nodes)) {
      const b = node.bindings[0];
      if (!b) continue;
      const score = (typeof at(node.props, b.propPointer) === "number" ? 2 : 1) + (pipeOf(node, b.propPointer).length > 0 ? 2 : 0);
      if (!best || score > best.score) best = { score, s: { surfaceId: frame.surfaceId, nodeId: node.id } };
    }
  return best?.s;
}

const stateKeyOf = (operand: unknown): string | undefined => (isRow(operand) && typeof operand["state"] === "string" ? operand["state"] : undefined);
const COMPARE: Record<string, string> = { eq: "is", ne: "is not", gte: "is at least", lte: "is at most", in: "is one of" };
const FOLD: Record<string, string> = { sum: "Add up", avg: "Average", min: "Take the lowest", max: "Take the highest" };

/** The control a reader sets a state key with, by the name on it. */
function setBy(frame: Frame, key: string): string {
  const control = Object.values(frame.nodes).find((n) => n.source.props["stateKey"] === key || n.source.props["selectKey"] === key);
  return (control && nameOf(control)) ?? `“${key}”`;
}

/** One step of a pipe, in words. */
function said(op: PipeOp, frame: Frame): ReactNode {
  const [name, arg] = Object.entries(op as Record<string, unknown>)[0] ?? ["", undefined];
  if (name === "filter" && isRow(arg)) {
    const [how, operand] = Object.entries(arg).find(([k]) => k !== "field") ?? ["", undefined];
    const key = stateKeyOf(operand);
    const value = key ? frame.state[key] : operand;
    return (
      <>
        Keep rows where <b>{String(arg["field"])}</b> {COMPARE[how] ?? how} <b>{Array.isArray(value) ? value.join(", ") : String(value)}</b>
        {key ? <small>Set by {setBy(frame, key)} in the answer. Change it there and this changes too.</small> : null}
      </>
    );
  }
  if (name in FOLD)
    return (
      <>
        {FOLD[name]} <b>{String(arg)}</b>
      </>
    );
  if (name === "sort" && isRow(arg)) return <>Sort by <b>{String(arg["field"])}</b>{arg["dir"] === "desc" ? ", highest first" : ""}</>;
  if (name === "limit") return <>Keep the first <b>{String(arg)}</b></>;
  if (name === "select" && Array.isArray(arg)) return <>Keep <b>{arg.join(", ")}</b></>;
  if (name === "count") return <>Count the rows</>;
  return <code>{JSON.stringify(op)}</code>;
}

const fieldsOf = (pipe: Pipe): string[] =>
  pipe.flatMap((op) => {
    const [name, arg] = Object.entries(op as Record<string, unknown>)[0] ?? ["", undefined];
    if (isRow(arg)) return [String(arg["field"])];
    if (Array.isArray(arg)) return arg.map(String);
    return name in FOLD ? [String(arg)] : [];
  });

/** The host's rows, with the ones this part leaves out crossed off. */
function Rows({ rows, kept, used, folded }: { readonly rows: readonly Row[]; readonly kept: ReadonlySet<Row>; readonly used: readonly string[]; readonly folded: string | undefined }) {
  const keys = [...new Set(rows.slice(0, MAX_ROWS).flatMap((r) => Object.keys(r)))];
  // What the plan reads comes first when there is no room for every field.
  const wanted = keys.length > MAX_COLUMNS ? [...keys].sort((a, b) => Number(used.includes(b)) - Number(used.includes(a))).slice(0, MAX_COLUMNS) : keys;
  const columns = keys.filter((k) => wanted.includes(k));
  const number = (k: string) => rows.every((r) => r[k] === undefined || r[k] === null || typeof r[k] === "number");
  const more = rows.length - MAX_ROWS;
  return (
    <>
      <table className="rows">
        <thead>
          <tr>
            {columns.map((k) => (
              <th key={k} scope="col" data-number={number(k) || undefined}>
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, MAX_ROWS).map((r, i) => (
            <tr key={i} data-out={!kept.has(r) || undefined}>
              {columns.map((k) => (
                <td key={k} data-number={number(k) || undefined} data-read={(kept.has(r) && k === folded) || undefined}>
                  {plain(r[k], 24)}
                  {k === columns[0] && !kept.has(r) ? <span className="sr-only"> (left out)</span> : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {more > 0 ? <p className="quiet small">and {more} more</p> : null}
    </>
  );
}

const extent = (v: unknown): string => (Array.isArray(v) ? `${v.length} ${v.length === 1 ? "item" : "items"}` : isRow(v) ? `${Object.keys(v).length} fields` : plain(v, 40));

/** One record, field by field. */
function Fields({ of }: { readonly of: Row }) {
  const all = Object.entries(of);
  return (
    <>
      <table className="rows">
        <tbody>
          {all.slice(0, MAX_ROWS).map(([k, v]) => (
            <tr key={k}>
              <th scope="row">{k}</th>
              <td>{extent(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {all.length > MAX_ROWS ? <p className="quiet small">and {all.length - MAX_ROWS} more</p> : null}
    </>
  );
}

/** The path one bound value took, from the host's data to the page. */
export function Story({ model, frame, node }: { readonly model: Model; readonly frame: Frame; readonly node: FrameNode }) {
  const b = node.bindings.find((x) => x.state === "present") ?? node.bindings[0];
  const message = model.message;
  if (!b || !message) return null;
  const raw = resolvePointer(message.data, b.dataPointer, message.annotations);
  const pipe = pipeOf(node, b.propPointer);
  const value = at(node.props, b.propPointer);
  const rows = raw.state === "present" && Array.isArray(raw.value) && raw.value.length > 0 && raw.value.every(isRow) ? (raw.value as readonly Row[]) : undefined;
  // A step that turns rows into one figure ends the part of the pipe that chooses rows.
  const folds = pipe.findIndex((op) => Object.keys(op)[0]! in FOLD || "count" in op);
  const choosing = (folds < 0 ? pipe : pipe.slice(0, folds)).filter((op) => !("select" in op));
  const chosen = rows && choosing.length > 0 ? applyPipe(raw.state === "present" ? raw.value : undefined, choosing, frame.state) : undefined;
  const kept = new Set<Row>(rows ? (chosen?.ok && Array.isArray(chosen.value) ? (chosen.value as Row[]) : chosen ? [] : rows) : []);
  const last = folds < 0 ? undefined : Object.entries(pipe[folds] as Record<string, unknown>)[0];
  const outcome = (i: number): string => {
    const step = raw.state === "present" ? applyPipe(raw.value, pipe.slice(0, i + 1), frame.state) : undefined;
    if (!step) return "";
    if (!step.ok) return step.reason;
    return Array.isArray(step.value) ? `${step.value.length} of ${rows?.length ?? step.value.length} rows` : preview(step.value, 24);
  };
  return (
    <ol className="story">
      <li>
        <p>
          <em>
            Your app’s data at <code>{b.dataPointer || "/"}</code>
          </em>
          <span>{rows ? `${rows.length} ${rows.length === 1 ? "row" : "rows"}` : raw.state === "present" ? extent(raw.value) : raw.state}</span>
        </p>
        {rows ? <Rows rows={rows} kept={kept} used={fieldsOf(pipe)} folded={last && typeof last[1] === "string" ? last[1] : undefined} /> : raw.state === "present" && isRow(raw.value) ? <Fields of={raw.value} /> : null}
      </li>
      {pipe.map((op, i) => (
        <li key={i}>
          <p>
            <em>{said(op, frame)}</em>
            <span>{outcome(i)}</span>
          </p>
        </li>
      ))}
      <li>
        <p>
          <em>
            Drawn as <b>{node.type}</b>
          </em>
          {b.state !== "present" ? <strong>{b.state}</strong> : isRow(value) ? null : <strong>{shownAs(node) ?? plain(value, 28)}</strong>}
        </p>
      </li>
    </ol>
  );
}

/** For a control: what it holds, and the parts that follow it. */
export function Follows({ model, frame, stateKey }: { readonly model: Model; readonly frame: Frame; readonly stateKey: string }) {
  const followers = Object.values(frame.nodes).filter((n) => JSON.stringify(n.source.props).includes(`{"state":${JSON.stringify(stateKey)}}`));
  return (
    <ol className="story">
      <li>
        <p>
          <em>The reader’s choice, kept in the browser</em>
          <span>{plain(frame.state[stateKey], 28)}</span>
        </p>
      </li>
      <li>
        <p>{followers.length === 0 ? "Nothing in this answer reads it." : "These follow it, with no call to a model"}</p>
        {followers.length > 0 ? (
          <div className="followers">
            {followers.map((n) => (
              <button key={n.id} type="button" onClick={() => model.select({ surfaceId: frame.surfaceId, nodeId: n.id })}>
                {nameOf(n) ?? n.type}
              </button>
            ))}
          </div>
        ) : null}
      </li>
    </ol>
  );
}
