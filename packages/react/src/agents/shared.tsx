"use client";
/**
 * What the agent cards share. Each is drawn from a record your app keeps about its agent, never from what a model
 * says about itself: a model names the card and where the record is, and cannot write "approved" or "12 sources".
 */
import { checkUrl, DEFAULT_LIMITS, structuralEqual } from "@parergon/core";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { UNAVAILABLE } from "../actions.js";
import { defaultCatalog } from "../catalog/index.js";
import { ActionFeedback, busy } from "../catalog/action-feedback.js";
import { Icon } from "../icons.js";
import { any, flag, isRecord, lasting, many as manyOf, moment, one as oneOf, Pill, unread, type Act, type Meta, type Read, type Spec } from "../packs/card.js";
import { useParergon } from "../provider.js";
import { inOrder, isTime } from "../sets/shared.js";
import { words } from "../statement.js";
import type { Catalog } from "../types.js";

type Role = "data" | "interactive" | "planning";
const WAITS = /^(pending|waiting|open|opened|requested|new|unread|undecided|unanswered|inreview|interrupted|(awaiting|waitingfor|needs|requires|pending)(your)?(action|approval|answer|decision|response|reply|review|input|confirmation)?|(action|approval|input|review|response)(required|requested))$/;
/** Whether a request still waits for an answer. Only words known to mean so: "awaiting execution" was answered, and so was "needs changes". */
export const isOpen = (status: string) => WAITS.test(plainly(status));

/** Like the business cards, but without a button of the plan's own: under any label it could send an approval. */
export const one = <const S extends Spec>(type: string, about: string, spec: S, body: (r: Read<S>, meta: Meta) => ReactNode, role: Role = "data", acts: readonly string[] | null = null) => oneOf(type, about, spec, body, role, acts);
export const many = <const S extends Spec>(type: string, about: string, spec: S, body: (rows: readonly Read<S>[], meta: Meta) => ReactNode) => manyOf(type, about, spec, body, "data", null);

export const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Those that are there, with commas between. */
export const listed = (...of: readonly (string | false | undefined)[]) => of.filter(Boolean).join(", ");

/* Where something stands ------------------------------------------------------------------------- */

/** Without what joins or ends words, for comparing. Digits and other alphabets stay. */
export const plainly = (t: string) => t.trim().toLowerCase().replace(/[\s_-]+|[.!]$/g, "");

export type Stage = "done" | "running" | "waiting" | "failed" | "skipped" | "todo" | "other";
const STAGES: readonly (readonly [Stage, RegExp])[] = [
  ["done", /^(done|completed?|succeeded|success|successful|finished|ok|passed|worked|merged|resolved)$/],
  ["running", /^(running|inprogress|active|started|working|processing)$/],
  ["waiting", /^(waiting|blocked|paused|onhold|(requires|needs|awaiting|waitingfor)(action|approval|input|review|answer)|(action|approval|input|review)required|pending(approval|review)|inreview|interrupted)$/],
  ["failed", /^(failed|failure|error|errored|timedout|timeout|crashed|startupfailure)$/],
  ["skipped", /^(skipped|cancell?ed|aborted)$/],
  ["todo", /^(todo|pending|queued|scheduled|notstarted|planned|next)$/],
];
/** A status in the words of these cards. One they do not know is shown as it came, and counted as neither good nor bad. */
export function stageOf(status: string | undefined): Stage | undefined {
  if (status === undefined) return undefined;
  // Only what joins words is taken out: "0 failed" is not "failed".
  const plain = plainly(status);
  return STAGES.find(([, r]) => r.test(plain))?.[0] ?? "other";
}
const WORD: { readonly [K in Stage]: string } = { done: "Done", running: "Running", waiting: "Waiting", failed: "Failed", skipped: "Skipped", todo: "To do", other: "Other" };
/** The word for a status. */
export function stageWord(status: string | undefined): string {
  const stage = stageOf(status);
  return stage === undefined ? "No status" : stage === "other" ? capital(words(status!)) : WORD[stage];
}
const TONE: { readonly [K in Stage]?: "good" | "bad" | "warn" } = { done: "good", failed: "bad", waiting: "warn" };

/** Where a step, a call or a run stands, however its service says so. */
export const STATUS = { status: any(["state"]), conclusion: any(["outcome"]), error: any(["errorMessage", "errorText"]) } as const;
/** The same, for a to-do list that only ticks things off. */
export const TICKED = { ...STATUS, finished: flag(["completed", "done"]) } as const;
/** A word that may come in a record: { name: "Done", type: "completed" }. */
export const wordOf = (v: unknown): string | undefined => {
  const t = isRecord(v) ? ["name", "label", "value", "type"].map((k) => v[k]).find((x) => typeof x === "string" && x.trim() !== "") : v;
  return (typeof t === "string" && t.trim() !== "") || typeof t === "number" ? String(t) : undefined;
};
/** What went wrong, in the record's words. An error that is there and cannot be read is still an error. */
export function errorOf(v: unknown): string | undefined {
  if (v === undefined || v === null || v === false || v === 0 || v === "" || (Array.isArray(v) && v.length === 0)) return undefined;
  if (v === true) return "It failed, and no reason is recorded.";
  if (typeof v === "string") return v;
  if (typeof v === "number") return `Error ${v}`;
  if (Array.isArray(v)) return v.map(errorOf).filter(Boolean).join(" ");
  const r = v as Record<string, unknown>;
  const said = ["message", "detail", "reason", "description", "error"].map((k) => r[k]).find((x) => typeof x === "string" && x !== "");
  const code = wordOf(r["code"]);
  return said !== undefined ? String(said) : code !== undefined ? `Error ${code}` : "An error is recorded, but it could not be read.";
}
export interface Stood {
  readonly status: string | undefined;
  readonly stage: Stage | undefined;
  readonly error: string | undefined;
  /** It has a status that is withheld or cannot be read: not the same as having none. */
  readonly lost: boolean;
}
export function stood(r: { readonly status?: unknown; readonly conclusion?: unknown; readonly error?: unknown; readonly finished?: boolean | undefined }): Stood {
  const [said, came, error] = [wordOf(r.status), wordOf(r.conclusion), errorOf(r.error)];
  // "completed" may only mean that it ended: how it ended is in the conclusion, or in the error.
  const ended = said === undefined || stageOf(said) === "done";
  const base = ended && came !== undefined ? came : ended && (unread(r, "conclusion") || r.conclusion !== undefined) ? undefined : (said ?? (r.finished === undefined ? undefined : r.finished ? "done" : "to do"));
  const status = error !== undefined && (base === undefined || stageOf(base) === "done") ? "failed" : base;
  return { status, stage: stageOf(status), error, lost: status === undefined && (unread(r, "status", "conclusion", "finished") || r.status !== undefined || r.conclusion !== undefined) };
}
export const stoodWord = (s: Stood) => (s.lost ? "Status not shown" : stageWord(s.status));
export const Standing = ({ of }: { readonly of: Stood }) => (of.status === undefined && !of.lost ? null : <Pill tone={of.stage && TONE[of.stage]}>{stoodWord(of)}</Pill>);
const MARK = { done: "check", failed: "cross", waiting: "warning" } as const;
/** A mark for a stage. The words beside it, or hidden with it, say the same. */
export const Mark = ({ stage }: { readonly stage: Stage }) => (
  <span className="prg-a-mark" data-stage={stage} aria-hidden="true">
    {stage === "done" || stage === "failed" || stage === "waiting" ? <Icon name={MARK[stage]} /> : null}
  </span>
);
/** "3 done, 1 failed". */
export const tally = (stages: readonly Stage[]) =>
  listed(...(Object.keys(WORD) as Stage[]).map((s) => [stages.filter((x) => x === s).length, WORD[s].toLowerCase()] as const).map(([n, word]) => n > 0 && `${n} ${word}`));

/* How long --------------------------------------------------------------------------------------- */

export interface Timed {
  readonly seconds?: number | undefined;
  readonly ms?: number | undefined;
  readonly started?: string | undefined;
  readonly ended?: string | undefined;
}
const EPOCH = /^1\d{9}(\d{3})?(\.\d+)?$/;
/** Seconds or milliseconds since 1970 as a time to read; any other text as it came. */
const dated = (time: string) => (EPOCH.test(time) ? new Date(Number(time) * (parseInt(time).toString().length > 10 ? 1 : 1000)).toISOString() : time);
/** A time as it was written, always with its zone when it says one: a deadline without it is another deadline. */
export function when(given: string | undefined) {
  const value = given === undefined ? undefined : dated(given.trim());
  const m = moment(value);
  const [, sign, h, min] = /([+-])(\d\d):?(\d\d)$/.exec((m.clock && /\d:\d\d/.test(value!) && value) || "") ?? [];
  const zone = m.utc ?? (sign ? (Number(h) + Number(min) === 0 ? "UTC" : `UTC${sign === "-" ? "\u2212" : "+"}${Number(h)}${min === "00" ? "" : `:${min}`}`) : undefined);
  return { ...m, clock: listed(m.clock, zone).replace(", ", " ") || undefined, text: m.utc || !zone ? m.text : `${m.text} ${zone}` };
}
/** When it was, to the part of a second, for a time that says its zone. */
export function instant(given: string | undefined): number | undefined {
  const time = given === undefined ? undefined : dated(given.trim());
  const t = time !== undefined && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?(z|[+-]\d\d:?\d\d)$/i.test(time.trim()) ? Date.parse(time.trim().replace(" ", "T")) : NaN;
  return Number.isNaN(t) ? undefined : t;
}
/**
 * Rows oldest first, with their times. `sure` is false when that cannot be known: some say their zone and others do not,
 * or one cannot be read as a time, and then they stay as they came. Times in several zones are all given in UTC, so that
 * the days and clocks shown run the same way as the rows.
 */
export function inTime<T>(rows: readonly T[], of: (row: T) => string | undefined): { readonly rows: readonly { readonly row: T; readonly at: string | undefined }[]; readonly sure: boolean; readonly known: boolean } {
  const all = rows.map((row) => ({ row, at: of(row), t: instant(of(row)) }));
  const zoned = all.filter((x) => x.t !== undefined);
  if (zoned.length === 0) {
    const known = all.every((x) => isTime(x.at));
    return { rows: known ? inOrder(all, (x) => x.at) : all, sure: known, known };
  }
  const rough = all.map((x) => ({ ...x, t: x.t ?? (isTime(x.at) ? Date.parse(`${x.at!.slice(0, 10)}T${/^\d\d:\d\d/.test(x.at!.slice(11)) ? x.at!.slice(11, 16) : "00:00"}Z`) : NaN) }));
  const known = rough.every((x) => !Number.isNaN(x.t));
  const zones = new Set(zoned.map((x) => /(z|[+-]\d\d:?\d\d)$/i.exec(dated(x.at!.trim()))?.[0]!.toUpperCase()));
  const told = rough.map((x, i) => ({ row: x.row, t: x.t, at: zones.size > 1 && all[i]!.t !== undefined ? new Date(x.t).toISOString() : x.at }));
  const down = told.every((x, i) => i === 0 || told[i - 1]!.t >= x.t);
  return { rows: !known ? told : down ? told.reverse() : told.sort((a, b) => a.t - b.t), sure: known && zoned.length === all.length, known };
}
/** Seconds, when the record gives them or two times with their zones. Never against the clock on the wall. */
export function tookOf({ seconds, ms, started, ended }: Timed): number | undefined {
  const given = seconds ?? (ms === undefined ? undefined : ms / 1000);
  if (given !== undefined) return given >= 0 ? given : undefined;
  const [a, b] = [instant(started), instant(ended)];
  return a !== undefined && b !== undefined && b >= a ? (b - a) / 1000 : undefined;
}
export const took = (seconds: number) => {
  if (seconds < 0.9995) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 59.95) return `${Math.round(seconds * 10) / 10} s`;
  const whole = Math.round(seconds);
  return whole >= 3600 || whole % 60 === 0 ? lasting(whole / 60) : `${Math.floor(whole / 60)} min ${whole % 60} s`;
};

/* Words from a list ------------------------------------------------------------------------------ */

/** Each line of a list: text, or a record with a text in it. */
export const linesOf = (list: readonly unknown[] | undefined) =>
  (list ?? []).flatMap((v) => {
    if (!isRecord(v)) return typeof v === "string" && v.trim() !== "" ? [v] : [];
    const main = ["text", "claim", "title", "name"].find((k) => typeof v[k] === "string" && (v[k] as string).trim() !== "");
    if (main === undefined) return [];
    // What else it says goes with it: "billing" alone would hide that the access is to delete.
    const more = Object.entries(v).filter(([k, x]) => k !== main && k.toLowerCase() !== "id" && x !== null && x !== undefined && x !== "");
    return [more.length === 0 ? (v[main] as string) : `${v[main] as string} (${more.map(([k, x]) => `${words(k).toLowerCase()}: ${written(safe(k, x), 0)}`).join(", ")})`];
  });
export function Lines({ name, of, tone }: { readonly name: string; readonly of: readonly unknown[] | undefined; readonly tone?: "good" | "bad" | "warn" }) {
  const lines = linesOf(of);
  const lost = (of?.length ?? 0) - lines.length;
  return lines.length + lost === 0 ? null : (
    <div className="prg-a-lines" data-tone={tone}>
      <h4>{name}</h4>
      <ul>
        {lines.map((t, i) => (
          <li key={i}>
            <bdi>{t}</bdi>
          </li>
        ))}
      </ul>
      {lost > 0 ? <p className="prg-x-note">{`${lost} more could not be read.`}</p> : null}
    </div>
  );
}
/** The rest of a long list, a press away. What it says must tell of anything in there that a reader should not miss. */
export const More = ({ says, children }: { readonly says: string; readonly children: ReactNode }) => (
  <details className="prg-a-more">
    <summary>{says}</summary>
    {children}
  </details>
);
export const Alert = ({ children }: { readonly children: ReactNode }) => (
  <div className="prg-o-alert">
    <Icon name="warning" />
    <span>{children}</span>
  </div>
);

/* Links ------------------------------------------------------------------------------------------ */

/** The site an address really leads to, whatever its title says. */
export function siteOf(url: string | undefined): string | undefined {
  try {
    const u = new URL(url ?? "");
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "") : undefined;
  } catch {
    return undefined;
  }
}
/** A link where the app's policy allows the address, and the same words without one where it does not. */
export function Away({ to, children }: { readonly to: string | undefined; readonly children: ReactNode }) {
  const { policy } = useParergon();
  return to !== undefined && checkUrl(to, policy.url, DEFAULT_LIMITS).ok ? (
    <a className="prg-a-away" href={to} rel="noopener noreferrer nofollow" target="_blank">
      {children}
    </a>
  ) : (
    <>{children}</>
  );
}

/* What went in and came out ---------------------------------------------------------------------- */

const SECRET = /pass(word|wd|code)|secret|token$|api_?-?key|authori[sz]ation|cookie|credential|private_?-?key/i;
const MAX_TEXT = 4000;
/** A value, or "hidden" when its name is one for a secret. */
export const safe = (name: string, value: unknown) => (SECRET.test(name) && value !== null ? "hidden" : value);
/** JSON sent as text is looked into as well, and written out anew only when something in it had to be hidden. */
function masked(k: string, v: unknown): unknown {
  if (safe(k, v) !== v) return "hidden";
  if (isRecord(v) && "value" in v && ["name", "key", "header"].some((n) => typeof v[n] === "string" && SECRET.test(v[n]))) return { ...v, value: "hidden" };
  if (typeof v !== "string") return v;
  if (/^\s*[[{]/.test(v))
    try {
      const inner = JSON.parse(v) as unknown;
      const out = JSON.stringify(inner, masked, 2);
      if (out !== JSON.stringify(inner, undefined, 2)) return JSON.parse(out) as unknown;
    } catch {
      // Not JSON after all.
    }
  return v.replace(/\b(Bearer|Basic) [\w.~+/=-]{3,}/g, "$1 hidden");
}
/** A value as text to read. What is kept under a name for a secret is not shown: a net, not a promise. */
export function written(value: unknown, space = 2): string {
  const look = typeof value === "string" ? masked("", value) : value;
  const text = typeof look === "string" ? look : (JSON.stringify(look, masked, space) ?? "");
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n… ${text.length - MAX_TEXT} more characters` : text;
}
/** What went into a call and what came back, under their names. */
export const Raw = ({ name, value }: { readonly name: string; readonly value: unknown }) =>
  value === undefined ? null : (
    <div className="prg-a-raw">
      <h4>{name}</h4>
      {/* It scrolls, so the keyboard has to reach it. */}
      <pre tabIndex={0} role="group" aria-label={name}>
        {written(value)}
      </pre>
    </div>
  );

/* An answer from a person ------------------------------------------------------------------------ */

export interface Choice {
  readonly act: Act | undefined;
  readonly label: string;
  /** The word that has to go with the id, so that no button can send another's answer. */
  readonly answer: string;
  /** What is known once your app has taken the answer: that it went out, and not what came of it. */
  readonly sent: string;
  readonly primary?: boolean;
}
type Given = Choice & { readonly act: Act };
/** What was on show when a person began to read, and when they pressed a button. Kept by the card, so that a moment of loading does not lose it. */
interface Kept {
  readonly read: unknown;
  readonly pressed?: unknown;
}
/**
 * Buttons about one record. Each sends what the plan gave it, and a model wrote the plan. So that has to be exactly the
 * id of the record on show and the word on the button, and all go to the same action of your app: otherwise a person
 * could read one request and answer another, or decline and have it approved. And when the record changes while it is being
 * read, they are asked to read it again first. An answer belongs to the record it was given for: a question or an outcome
 * about an earlier one goes away. Your app still decides whether anything happens.
 */
export function Answers({ id, about, kept, choices, every = false }: { readonly id: string | undefined; readonly about: unknown; readonly kept: Meta["kept"]; readonly choices: readonly Choice[]; /** All of them or none: a person who can only agree has no choice. */ readonly every?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const had = useRef(false);
  const [, again] = useState(0);
  const given = choices.filter((c): c is Given => c.act !== undefined);
  const wrong =
    id === undefined
      ? "This has no id, so it cannot be answered here."
      : given.some(({ act: { payload, name }, answer }) => payload === undefined || Object.keys(payload).length !== 2 || !/^(string|number)$/.test(typeof payload["id"]) || String(payload["id"]) !== id || payload["answer"] !== answer || name !== given[0]!.act.name)
        ? "The buttons given for this do not match it, so they are left out."
        : every && given.length < choices.length
          ? "Not every answer was offered for this, so it cannot be answered here."
          : undefined;
  const open = given.length > 0 && wrong === undefined;
  if (open) kept.current ??= { read: about } satisfies Kept;
  const now = kept.current as Kept | undefined;
  const changed = open && !structuralEqual(now!.read, about);
  const mine = structuralEqual(now?.pressed, about);
  const asking = given.filter((c) => c.act.action.state.status === "confirming");
  const stale = open && asking.length > 0 && (changed || !mine);
  // The button that had the keyboard may be about to go.
  had.current = typeof document !== "undefined" && (box.current?.contains(document.activeElement) ?? false);
  useEffect(() => {
    if (stale) for (const c of asking) c.act.action.cancel();
  });
  useEffect(() => {
    // To the place and not to a button, so that a key pressed twice cannot answer what was not read.
    if (had.current && !box.current?.contains(document.activeElement)) box.current?.focus();
  }, [changed]);
  if (given.length === 0) return null;
  if (wrong !== undefined) return <p className="prg-x-note">{wrong}</p>;
  const stopped = given.some((c) => busy(c.act.action.state) || (mine && c.act.action.state.status === "success"));
  return (
    <div ref={box} tabIndex={-1} className="prg-a-answering">
      {changed ? (
        <div className="prg-a-changed" role="status">
          <Alert>This changed while it was open. Read it again before you answer.</Alert>
          <button
            type="button"
            className="prg-button"
            data-variant="secondary"
            onClick={() => {
              kept.current = { read: about } satisfies Kept;
              again((n) => n + 1);
            }}
          >
            I have read it
          </button>
        </div>
      ) : (
        <div className="prg-o-foot prg-a-answers">
          {given.map((c) => (
            <Answer key={c.label} choice={c} stopped={stopped} mine={mine} press={() => void (kept.current = { read: about, pressed: about } satisfies Kept)} />
          ))}
        </div>
      )}
    </div>
  );
}
function Answer({ choice, stopped, mine, press }: { readonly choice: Given; readonly stopped: boolean; readonly mine: boolean; readonly press: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const { action } = choice.act;
  const off = stopped || action.state === UNAVAILABLE;
  const { result } = action.state;
  // "Done" would say that the thing asked about has happened.
  const said = isRecord(result) && typeof result["message"] === "string" && result["message"].trim() !== "" ? action : { ...action, state: { ...action.state, result: { message: choice.sent } } };
  return (
    <span className="prg-action">
      <button
        ref={button}
        type="button"
        className="prg-button"
        data-variant={choice.primary ? "primary" : "secondary"}
        aria-disabled={off || undefined}
        onClick={() => {
          if (off) return;
          press();
          action.run();
        }}
      >
        {choice.label}
      </button>
      {mine || action.state === UNAVAILABLE || action.state.status === "pending" ? <ActionFeedback action={said} trigger={button} /> : null}
    </span>
  );
}

/* Packs ------------------------------------------------------------------------------------------ */

export interface AgentPack {
  readonly label: string;
  readonly about: string;
  /** The cards made for this work. */
  readonly own: readonly string[];
  /** Those and the general ones any answer needs, ready to give to the provider. */
  readonly catalog: Catalog;
}
const BASE = ["Markdown", "Heading", "Text", "Callout", "Stack", "Row", "Grid", "Card", "Tabs", "Table", "Kpi"];
export const pack = (label: string, about: string, cards: Catalog): AgentPack => Object.freeze({ label, about, own: Object.keys(cards), catalog: Object.freeze({ ...cards, ...Object.fromEntries(BASE.map((n) => [n, defaultCatalog[n]!])) }) });
