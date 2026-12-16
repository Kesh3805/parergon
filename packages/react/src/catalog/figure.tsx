import { useRef } from "react";
import { useRoll } from "../motion.js";
import { useStreaming } from "../streaming.js";
import { formatNumber, STATE_LABEL, type stateOf } from "./format.js";

/** A figure that rolls to its next value. A unit written after the number is set smaller than it. */
export function Figure({ value, unit }: { readonly value: number; readonly unit?: string | undefined }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [number = "", ...rest] = formatNumber(value, unit).split(" ");
  useRoll(ref, number, value);
  return (
    <>
      <span ref={ref} className="prg-figure">
        {number}
      </span>
      {rest.length ? <span className="prg-figure-unit"> {rest.join(" ")}</span> : null}
    </>
  );
}

export function ValueOrState({ value, state, unit }: { readonly value: unknown; readonly state: ReturnType<typeof stateOf>; readonly unit?: string | undefined }) {
  const streaming = useStreaming();
  if (state !== "present" || typeof value !== "number") {
    // Each value state is visibly distinct (PRD §8), not only announced: "No value" ≠ "Not available".
    // Until the message ends, a value that is not there yet may still be on its way.
    const label = state === "present" ? STATE_LABEL.null : STATE_LABEL[state === "missing" && streaming ? "loading" : state];
    return (
      <span className="prg-value-state" data-state={state}>
        {label}
      </span>
    );
  }
  return <Figure value={value} unit={unit} />;
}
