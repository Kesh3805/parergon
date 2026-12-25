/** An app's own events: applied once and in order, however they arrive. */
import { expect, it } from "vitest";
import { changeRows, createFeed, type FeedAnswer } from "../src/feed/index.js";

type Row = { id: string; n: number };
type Said = { id: string; rev?: number; seq: number; text?: string; rows?: Row[]; change?: { added?: Row[]; changed?: Row[]; removed?: string[] }; done?: boolean };
type Value = { text: string; rows: readonly Row[] };
const feed = createFeed<Said | "ping", Value>({
  place: (e) => (e === "ping" ? undefined : { id: e.id, seq: e.seq, ...(e.rev ? { revision: e.rev } : {}) }),
  start: { text: "", rows: [] },
  apply: (now, e) => (e === "ping" ? {} : e.text ? { text: (now.text ?? "") + e.text } : e.rows ? { rows: e.rows } : e.change && now.rows ? { rows: changeRows(now.rows, "id", e.change) } : {}),
  isLast: (e) => e !== "ping" && e.done === true,
});
const run = (events: readonly (Said | "ping")[], from = feed.empty) => events.reduce((all, e) => feed.add(all, e), from);
const plain = (all: readonly FeedAnswer<unknown, Value>[]) => all.map(({ id, revision, value, complete }) => ({ id, revision, value, complete }));

const events: Said[] = [
  { id: "a", seq: 1, text: "One. " },
  { id: "a", seq: 2, rows: [{ id: "x", n: 1 }, { id: "y", n: 2 }] },
  { id: "a", seq: 3, change: { changed: [{ id: "x", n: 5 }], removed: ["y"] } },
  { id: "a", seq: 4, change: { added: [{ id: "z", n: 3 }] } },
  { id: "a", seq: 5, text: "Two." },
  { id: "a", seq: 6, done: true },
];
const whole = plain(run(events));

it("comes to the same answer in every order, with everything sent twice", () => {
  expect(whole).toEqual([{ id: "a", revision: 1, complete: true, value: { text: "One. Two.", rows: [{ id: "x", n: 5 }, { id: "z", n: 3 }] } }]);
  const orders = (list: Said[]): Said[][] => (list.length < 2 ? [list] : list.flatMap((e, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [e, ...rest])));
  for (const order of orders(events)) expect(plain(run([...order, ...order]))).toEqual(whole);
});

it("is not complete while an event is missing, even after the last one", () => {
  const [answer] = run(events.filter((e) => e.seq !== 3));
  expect(answer).toMatchObject({ complete: false, gap: true });
  expect(run([events[2]!], run(events.filter((e) => e.seq !== 3)))[0]).toMatchObject({ complete: true, gap: false });
});

it("keeps what was there until a newer revision says that part, and hears no older one after", () => {
  const newer = run([{ id: "a", rev: 2, seq: 1, text: "New." }], run(events));
  expect(plain(newer)[0]).toMatchObject({ revision: 2, complete: false, value: { text: "New.", rows: whole[0]!.value.rows } });
  // The first revision's changes do not touch the second's rows, and a change before any rows changes nothing.
  expect(run([{ id: "a", seq: 7, change: { removed: ["x"] } }], newer)).toBe(newer);
  const rows = run([{ id: "a", rev: 2, seq: 2, rows: [] }], newer);
  expect(rows[0]!.value).toEqual({ text: "New.", rows: [] });
});

it("returns the same list for an event that changes nothing, and leaves other answers alone", () => {
  const one = run(events);
  for (const e of ["ping", events[0]!, { id: "a", seq: 0, text: "?" }, { id: "a", seq: 1.5, text: "?" }] as const) expect(feed.add(one, e)).toBe(one);
  const two = run([{ id: "b", seq: 1, text: "Else." }], one);
  expect(two[0]).toBe(one[0]);
  expect(two).toHaveLength(2);
});

it("folds a long answer without starting over at every word", () => {
  const long = Array.from({ length: 20_000 }, (_, i) => ({ id: "a", seq: i + 1, text: "w" }));
  const began = performance.now();
  expect(run(long)[0]!.value.text).toHaveLength(20_000);
  expect(performance.now() - began).toBeLessThan(2000);
});
