"use client";
/**
 * A figure worked out in the open. Core works every calculation out, in order, before anything is drawn,
 * and keeps the result in state for whatever reads it; this shows the result with its working written
 * beside it, and when there is none, which term stopped it and why.
 *
 * Loaded the first time one is drawn. What it shares with the first load is handed to it rather than
 * imported, so that loading it on demand does not split the first load into pieces that compress worse.
 */
import type { CalcOp, calculate } from "@parergon/core";
import { Fragment } from "react";
import type { Figure } from "../catalog/figure.js";
import type { formatNumber, stateOf, STATE_LABEL } from "../catalog/format.js";
import type { useStreaming } from "../streaming.js";
import type { ComponentRenderProps as P } from "../types.js";

/** What the first load already has. */
export interface Kit {
  readonly calculate: typeof calculate;
  readonly Figure: typeof Figure;
  readonly formatNumber: typeof formatNumber;
  readonly stateOf: typeof stateOf;
  readonly STATE_LABEL: typeof STATE_LABEL;
  readonly useStreaming: typeof useStreaming;
}

interface Term {
  readonly label: string;
  readonly value?: unknown;
  readonly unit?: string;
}

export interface CalculationProps {
  readonly label: string;
  readonly how: CalcOp;
  readonly terms: readonly Term[];
  readonly unit?: string;
  readonly note?: string;
}

/** What stands between two terms: a sign to see, and the words to hear. Least and most are said before them all. */
const SIGN: Record<CalcOp, readonly [sign: string, word: string]> = {
  add: ["+", "plus"],
  subtract: ["\u2212", "minus"],
  multiply: ["\u00d7", "times"],
  divide: ["\u00f7", "divided by"],
  min: [",", "and"],
  max: [",", "and"],
};

/** Spacing comes from the line's gap, so each piece stands alone. */
const Between = ({
  sign,
  word,
}: {
  readonly sign: string;
  readonly word: string;
}) => (
  <i>
    <span aria-hidden="true">{sign}</span>
    <span className="prg-sr">{` ${word} `}</span>
  </i>
);

export default ({
  calculate,
  Figure,
  formatNumber,
  stateOf,
  STATE_LABEL,
  useStreaming,
}: Kit) => {
  /** A term as it is read: a figure in its own unit, a switch on or off, or a dash for what is not there. */
  const said = (v: unknown, unit: string | undefined) =>
    typeof v === "boolean"
      ? v
        ? "on"
        : "off"
      : typeof v === "number" && Number.isFinite(v)
        ? formatNumber(v, unit)
        : "\u2014";

  return function Calculation({ props, node, idPrefix }: P<CalculationProps>) {
    const streaming = useStreaming();
    const { how, unit } = props;
    const terms = props.terms ?? [];
    const worked = calculate(
      how,
      terms.map((t) => t.value),
    );
    let why = "Too large to show";
    if (!worked.ok && worked.reason !== "too-large") {
      const name = terms[worked.term]?.label ?? "A term";
      const state = stateOf(node, `/terms/${worked.term}/value`);
      // Until the message ends, a figure that is not there yet may still be on its way.
      why =
        worked.reason === "zero"
          ? `${name} is zero, so this cannot be divided`
          : worked.reason === "not-a-number"
            ? `${name} is not a number`
            : `${name}: ${(state === "present" ? STATE_LABEL.null : STATE_LABEL[state === "missing" && streaming ? "loading" : state]).toLowerCase()}`;
    }
    const result = worked.ok ? formatNumber(worked.value, unit) : undefined;
    const [sign, word] = SIGN[how];
    // A control's figure is the plan's own until the reader sets it, and is never the app's.
    const from = (as: "suggested" | "chosen") =>
      terms
        .filter((_, i) => node.given?.[i] === as)
        .map((t) => t.label)
        .join(", ");
    const [suggested, chosen] = [from("suggested"), from("chosen")];
    const given = suggested
      ? `Rests on suggested values: ${suggested}`
      : chosen && `Rests on values you set: ${chosen}`;
    // A term without a unit of its own is counted in the result's when it is added to it or compared with it.
    const own = how === "multiply" || how === "divide" ? undefined : unit;
    return (
      <section
        className="prg-x prg-calculation"
        aria-labelledby={`${idPrefix}-h`}
      >
        <div className="prg-x-head">
          <h3 className="prg-section-title" id={`${idPrefix}-h`}>
            {props.label}
          </h3>
        </div>
        {worked.ok ? (
          <p className="prg-calculation-said">
            <strong>
              <Figure value={worked.value} unit={unit} />
            </strong>
          </p>
        ) : (
          <p className="prg-value-state">{why}</p>
        )}
        {/* The working is always in view: a figure no one gave has to say where it came from. */}
        <p className="prg-calculation-from">
          {how === "min" || how === "max" ? (
            <span className="prg-calculation-of">
              {how === "min" ? "The least of" : "The most of"}
            </span>
          ) : null}
          {terms.map((t, i) => (
            <Fragment key={i}>
              {i > 0 ? <Between sign={sign} word={word} /> : null}
              <span>
                {t.label}{" "}
                <b>
                  <bdi>{said(t.value, t.unit ?? own)}</bdi>
                </b>
              </span>
            </Fragment>
          ))}
          {result === undefined ? null : (
            <>
              <Between sign="=" word="equals" />
              <span>
                <b>
                  <bdi>{result}</bdi>
                </b>
              </span>
            </>
          )}
        </p>
        {given ? <p className="prg-calculation-given">{given}</p> : null}
        {props.note ? <p className="prg-x-note">{props.note}</p> : null}
        <p className="prg-sr" role="status" aria-live="polite">
          {result === undefined
            ? why
            : `${props.label}: ${result}${suggested && `. ${given}`}`}
        </p>
      </section>
    );
  };
};
