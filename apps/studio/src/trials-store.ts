/**
 * Where a person's answers are kept: this browser, and nowhere else. Nothing here sends anything. The name in it
 * is drawn at random when they start, and goes when they delete their answers.
 */
import { EXPERIMENT, type Exposure } from "@parergon/trials";

const KEY = "parergon.trials.v1";
export interface Book {
  readonly person: string | undefined;
  readonly answers: readonly Exposure[];
}
const EMPTY: Book = { person: undefined, answers: [] };
/** The browser's storage can be switched off. Then the page remembers, for as long as it is open. */
const KEEPS = (() => {
  try {
    localStorage.setItem(`${KEY}.try`, "");
    localStorage.removeItem(`${KEY}.try`);
    return true;
  } catch {
    return false;
  }
})();
let held: Book | undefined = KEEPS ? undefined : EMPTY;

export function loadBook(): Book {
  if (held) return held;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Book> | null;
    return v && typeof v.person === "string" && Array.isArray(v.answers) ? { person: v.person, answers: v.answers.filter((a) => typeof a === "object" && a !== null) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function keep(book: Book): Book {
  if (!KEEPS) return (held = book);
  try {
    if (book.person === undefined) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(book));
    held = undefined;
  } catch {
    held = book;
  }
  return book;
}

/** Whether answers will still be here after the page is closed. */
export const isKept = () => held === undefined;
export const begin = (): Book => {
  const book = loadBook();
  return book.person ? book : keep({ person: crypto.randomUUID(), answers: [] });
};
export const forget = (): Book => keep(EMPTY);

const same = (a: Exposure, b: Exposure) => a.person === b.person && a.session === b.session && a.order === b.order;
/**
 * Opens a question, once. False when it was opened before, here or in another tab, and then it may not be shown.
 * It counts as left from now on, until something else is known.
 */
export function open(answer: Exposure): { readonly opened: boolean; readonly book: Book } {
  const book = loadBook();
  if (book.person !== answer.person || book.answers.some((a) => same(a, answer))) return { opened: false, book };
  return { opened: true, book: keep({ ...book, answers: [...book.answers, { ...answer, ended: "left" }] }) };
}

/** Says how an open question ended. The first word stands: after it, only how sure they were of that same answer can be added. */
export function close(answer: Exposure): Book {
  const book = loadBook();
  const was = book.answers.find((a) => same(a, answer));
  if (!was || (was.ended !== "left" && (was.sure !== undefined || was.answer !== answer.answer || was.ended !== answer.ended))) return book;
  return keep({ ...book, answers: book.answers.map((a) => (a === was ? answer : a)) });
}

/** The round they are in, and what they have done of it. A finished round counts until another is begun. */
export function roundOf(book: Book): { readonly session: number; readonly done: readonly Exposure[] } {
  const mine = book.answers.filter((a) => a.person === book.person && a.experiment === EXPERIMENT.id);
  const session = mine.reduce((n, a) => Math.max(n, a.session), 0);
  return { session, done: mine.filter((a) => a.session === session) };
}

export function watchBook(changed: (book: Book) => void): () => void {
  const on = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) changed(loadBook());
  };
  addEventListener("storage", on);
  return () => removeEventListener("storage", on);
}

/** Counts seconds while the page is in view, and all of them. */
export function stopwatch() {
  const began = performance.now();
  let total = 0;
  let since: number | undefined = document.hidden ? undefined : performance.now();
  const on = () => {
    if (document.hidden && since !== undefined) {
      total += performance.now() - since;
      since = undefined;
    } else if (!document.hidden) since ??= performance.now();
  };
  document.addEventListener("visibilitychange", on);
  return {
    seconds: () => tenths(total + (since === undefined ? 0 : performance.now() - since)),
    elapsed: () => tenths(performance.now() - began),
    stop: () => document.removeEventListener("visibilitychange", on),
  };
}
const tenths = (ms: number) => Math.round(ms / 100) / 10;
