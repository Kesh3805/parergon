/**
 * An app's own stream of events, folded into answers. Each event is applied once and in order, however it arrives:
 * late, twice, out of order, or again after a dropped connection. A newer revision of an answer takes its place part by
 * part, and nothing from an older one comes back.
 *
 * It asks nothing of the events but a way to say which answer, revision and place each belongs to. Pure: no DOM, no
 * clocks, and an event that changes nothing returns the very same list.
 */

export interface EventPlace {
  /** The answer it belongs to. */
  readonly id: string;
  /** Which revision of that answer. Default 1. */
  readonly revision?: number;
  /** Its number within the revision: 1, 2, 3 and so on. */
  readonly seq: number;
}

export interface FeedRules<E, V extends object> {
  /** Where an event belongs, or nothing when it is not part of an answer. */
  readonly place: (event: E) => EventPlace | undefined;
  /** What an answer holds before anything has arrived. */
  readonly start: V;
  /**
   * The parts of the answer an event changes, given what this revision holds so far. A part that this revision has not
   * said yet is not there, and the reader still sees the last revision's.
   */
  readonly apply: (now: Partial<V>, event: E) => Partial<V>;
  /** Whether this is the last event of its revision. */
  readonly isLast: (event: E) => boolean;
}

export interface FeedAnswer<E, V> {
  readonly id: string;
  readonly revision: number;
  readonly value: V;
  /** The last event has arrived, and every event before it. */
  readonly complete: boolean;
  /** Events before one that has arrived are still missing. */
  readonly gap: boolean;
  /** @internal */
  readonly inner: { readonly before: V; readonly now: Partial<V>; readonly next: number; readonly early: readonly (readonly [seq: number, event: E])[]; readonly ended: boolean };
}

export interface Feed<E, V> {
  readonly empty: readonly FeedAnswer<E, V>[];
  readonly add: (answers: readonly FeedAnswer<E, V>[], event: E) => readonly FeedAnswer<E, V>[];
}

export function createFeed<E, V extends object>({ place, start, apply, isLast }: FeedRules<E, V>): Feed<E, V> {
  const receive = (id: string, was: FeedAnswer<E, V> | undefined, revision: number, seq: number, event: E): FeedAnswer<E, V> | undefined => {
    if (was && revision < was.revision) return undefined;
    const same = was?.revision === revision ? was : undefined;
    let { before, now, next, early, ended } = same?.inner ?? { before: was?.value ?? start, now: {} as Partial<V>, next: 1, early: [], ended: false };
    if (seq < next || early.some(([s]) => s === seq)) return undefined;
    early = [...early, [seq, event] as const].sort((a, b) => a[0] - b[0]);
    // What is next in line is settled for good. What came early is kept, to be applied again once the gap is filled.
    while (early[0]?.[0] === next) {
      const settled = early[0][1];
      now = { ...now, ...apply(now, settled) };
      ended ||= isLast(settled);
      early = early.slice(1);
      next++;
    }
    const seen = early.reduce<Partial<V>>((v, [, e]) => ({ ...v, ...apply(v, e) }), now);
    return { id, revision, value: { ...before, ...seen }, complete: ended, gap: early.length > 0, inner: { before, now, next, early, ended } };
  };
  return {
    empty: [],
    add(answers, event) {
      const at = place(event);
      if (!at || !Number.isSafeInteger(at.seq) || at.seq < 1) return answers;
      const i = answers.findIndex((a) => a.id === at.id);
      const next = receive(at.id, answers[i], at.revision ?? 1, at.seq, event);
      return !next ? answers : i < 0 ? [...answers, next] : answers.map((a, k) => (k === i ? next : a));
    },
  };
}

export interface RowChange<R> {
  readonly added?: readonly R[] | undefined;
  readonly changed?: readonly Partial<R>[] | undefined;
  readonly removed?: readonly unknown[] | undefined;
}

/** Rows after a change: the removed go, the changed keep their place, and the added go at the end. */
export function changeRows<R extends object>(rows: readonly R[], key: keyof R, { added = [], changed = [], removed = [] }: RowChange<R>): readonly R[] {
  const byId = new Map(rows.map((r) => [r[key] as unknown, r]));
  for (const id of removed) byId.delete(id);
  for (const change of changed) {
    const row = byId.get(change[key]);
    if (row) byId.set(change[key], { ...row, ...change });
  }
  for (const row of added) byId.set(row[key], { ...byId.get(row[key]), ...row });
  return [...byId.values()];
}
