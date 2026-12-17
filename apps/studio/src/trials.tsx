/**
 * Trials: take part, see the layouts an answer can have, and read what came of it. Every layout shown here was made by
 * fixed rules and checked; no model is called. What people do is kept in this browser.
 */
import { ParergonMessage, ParergonProvider, type Theme } from "@parergon/react";
import { CONTROL, EXPERIMENT, KINDS, layoutFor, PEOPLE_NEEDED, planSession, readExport, report, REWRITES, taskOf, variantsOf, type Comparison, type Ended, type Exposure, type Kind, type Report, type Sure, type Tally, type Task, type Variant, type Variants } from "@parergon/trials";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { CopyButton } from "./dock.js";
import { everything } from "./everything.js";
import { useMedia } from "./overlay.js";
import { begin, close, forget, isKept, loadBook, open, roundOf, stopwatch, watchBook, type Book } from "./trials-store.js";
import "./trials.css";

export type TrialsView = "take-part" | "layouts" | "results";
const VIEWS: readonly (readonly [TrialsView, string])[] = [["take-part", "Take part"], ["layouts", "Layouts"], ["results", "Results"]];
const KIND: { readonly [K in Kind]: string } = { find: "Finding one", compare: "Comparing two seasons", trend: "Following a change", share: "Judging a share", choose: "Choosing by two measures" };
const SHORT: { readonly [rewrite: string]: string } = { "line-to-bars": "Bars", "bars-to-line": "Line", "chart-to-table": "Table", "table-to-bars": "Bars", "in-order": "In order", "bars-to-donut": "Donut", "side-by-side": "Back to back", "pick-first": "First, named" };
const saysOf = (rewrite: string) => REWRITES.find((r) => r.id === rewrite)?.says ?? rewrite;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

function Layout({ variant, task, theme, motion = "auto", onBroken }: { variant: Variant; task: Task; theme: Theme; motion?: "auto" | "none"; onBroken?: () => void }) {
  const message = useMemo(() => ({ id: variant.decision.id, status: "complete" as const, parts: [{ type: "surface" as const, id: variant.surface.id, surface: variant.surface }] }), [variant]);
  return (
    <ParergonProvider registry={everything} theme={theme} motion={motion} onDiagnostic={(d) => d.severity === "error" && onBroken?.()}>
      <ParergonMessage key={variant.decision.id} message={message} data={task.data} mode="planned" />
    </ParergonProvider>
  );
}

export function TrialsPage({ theme, view, onView }: { theme: Theme; view: TrialsView; onView: (v: TrialsView) => void }) {
  const [book, setBook] = useState(loadBook);
  useEffect(() => watchBook(setBook), []);
  return (
    <article className="catalog-page trials-page" aria-labelledby="trials-title">
      <header className="catalog-head">
        <h2 id="trials-title">Trials</h2>
        <p>One answer can be laid out in several ways and still say the same. Which way do people read best?</p>
        <div className="seg trials-views" role="group" aria-label="Trials">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => onView(id)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {view === "take-part" ? <TakePart book={book} onBook={setBook} theme={theme} onResults={() => onView("results")} /> : view === "layouts" ? <Layouts theme={theme} /> : <Results book={book} onBook={setBook} onStart={() => onView("take-part")} />}
    </article>
  );
}

/* ---------- Take part ---------- */

const SURE: readonly (readonly [Sure, string])[] = [["guess", "A guess"], ["fairly", "Fairly sure"], ["sure", "Sure"]];
const ROOM = `(min-width: ${EXPERIMENT.width}px)`;
/** Seconds before the end when they are told of it. */
const WARN = 30;

function TakePart({ book, onBook, theme, onResults }: { book: Book; onBook: (b: Book) => void; theme: Theme; onResults: () => void }) {
  const [going, setGoing] = useState<{ readonly person: string; readonly session: number }>();
  const room = useMedia(ROOM);
  const go = useRef<HTMLButtonElement>(null);
  const stopped = useRef(false);
  const { done } = roundOf(book);
  const start = () => {
    const next = begin();
    onBook(next);
    const round = roundOf(next);
    setGoing({ person: next.person!, session: isOver(round.done) ? round.session + 1 : round.session });
  };
  useEffect(() => {
    if (!going && stopped.current) go.current?.focus();
    stopped.current = false;
  }, [going]);

  // Answers deleted in another tab take the round they belonged to with them.
  if (going && going.person === book.person) {
    const stop = () => {
      stopped.current = true;
      setGoing(undefined);
    };
    return <Round key={`${going.person} ${going.session}`} {...going} book={book} onBook={onBook} theme={theme} room={room} onAnother={start} onStop={stop} onResults={onResults} />;
  }
  const left = EXPERIMENT.perSession - nextOf(done);
  return (
    <section className="trials-intro" aria-label="Take part">
      <ul>
        <li>Eight questions about made-up figures. Some come as a chart, some as a table.</li>
        <li>You read the question first. The figures come when you ask for them, and you then have {EXPERIMENT.limit / 60} minutes.</li>
        <li>{isKept() ? "Your answers and how long they took stay in this browser. You can export them or delete them." : "This browser keeps nothing for this page, so your answers go when you close it. You can export them first."}</li>
        <li>This is a pilot. It finds out whether the questions work, and not yet which layout is better.</li>
      </ul>
      {room ? (
        <button ref={go} type="button" className="primary trials-go" onClick={start}>
          {done.length === 0 ? "Start" : left > 0 ? `Carry on, ${left} left` : "Answer eight more"}
        </button>
      ) : (
        <NoRoom />
      )}
    </section>
  );
}

const NoRoom = () => (
  <p className="trials-note trials-room" role="status">
    The charts need a wider page than this one, or they lose their names. Turn the phone on its side, or open this on a computer.
  </p>
);

/** A question that was opened and left is over: to see it again would be to answer it twice. */
const nextOf = (done: readonly Exposure[]) => done.reduce((n, a) => Math.max(n, a.order + 1), 0);
const isOver = (done: readonly Exposure[]) => nextOf(done) >= EXPERIMENT.perSession;

type Step = { readonly at: "read" } | { readonly at: "look"; readonly opening: Exposure } | { readonly at: "sure"; readonly given: Exposure } | { readonly at: "over"; readonly why: "late" | "broken" };

function Round({ person, session, book, onBook, theme, room, onAnother, onStop, onResults }: { person: string; session: number; book: Book; onBook: (b: Book) => void; theme: Theme; room: boolean; onAnother: () => void; onStop: () => void; onResults: () => void }) {
  const plan = useMemo(() => planSession(person, session), [person, session]);
  const mine = book.answers.filter((a) => a.person === person && a.session === session && a.experiment === EXPERIMENT.id);
  const [order, setOrder] = useState(() => nextOf(mine));
  const [step, setStep] = useState<Step>({ at: "read" });
  const [drawn, setDrawn] = useState<{ readonly order: number; readonly variant: Variant | undefined }>();
  const [hurry, setHurry] = useState(false);
  const now = plan[order];
  const ready = drawn?.order === order;
  const variant = ready ? drawn.variant : undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  const figures = useRef<HTMLDivElement>(null);
  const watch = useRef<ReturnType<typeof stopwatch>>(undefined);
  const opened = useRef(false);

  useEffect(() => {
    if (!now) return;
    let stale = false;
    const set = (v: Variant | undefined) => {
      if (!stale) setDrawn({ order, variant: v });
    };
    layoutFor(now, everything).then(set, () => set(undefined));
    return () => {
      stale = true;
    };
  }, [now, order]);

  // Another tab may have gone further in this round. What was opened there is over here too.
  const further = nextOf(mine);
  useEffect(() => {
    if (step.at === "read" && further > order) setOrder(further);
  }, [step.at, further, order]);

  const next = () => {
    setStep({ at: "read" });
    setOrder((n) => n + 1);
  };
  const end = (opening: Exposure, ended: Exposure["ended"], more: Partial<Exposure> = {}) => {
    const given: Exposure = { ...opening, ended, ...(opened.current ? { opened: true } : {}), ...more };
    onBook(close(given));
    return given;
  };
  const show = () => {
    const opening: Exposure = { experiment: EXPERIMENT.id, person, session, order, arm: now!.arm, layout: variant!.decision.id, width: innerWidth, ended: "left" };
    const { opened: fresh, book: after } = open(opening);
    onBook(after);
    if (fresh) setStep({ at: "look", opening });
  };

  useEffect(() => {
    if (step.at === "read" || step.at === "over") heading.current?.focus({ preventScroll: true });
    if (step.at !== "look") return;
    opened.current = false;
    figures.current?.focus({ preventScroll: true });
    // Two frames on, the figures are on the screen, and the time starts.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        watch.current = stopwatch();
      });
    });
    const limit = setInterval(() => {
      const seconds = watch.current?.seconds() ?? 0;
      setHurry(seconds >= EXPERIMENT.limit - WARN);
      if (seconds < EXPERIMENT.limit) return;
      end(step.opening, "late");
      setStep({ at: "over", why: "late" });
    }, 500);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(limit);
      watch.current?.stop();
      watch.current = undefined;
      setHurry(false);
    };
  }, [step.at, order]);

  if (!now) return <Done plan={plan} mine={mine} headed={heading} onAnother={onAnother} onResults={onResults} />;
  const { task } = now;
  const unmade = step.at === "read" && ready && !variant;
  const over = step.at === "over" ? step.why : unmade ? "broken" : undefined;

  return (
    // The second click of a double click lands on whatever came in place of the first, and was not meant for it.
    <section className="trials-round" aria-label="Question" onClickCapture={(e) => e.detail > 1 && e.stopPropagation()}>
      <div className="trials-bar">
        <div className="trials-dots" aria-hidden="true">
          {plan.map((p) => (
            <i key={p.order} data-done={p.order < order || undefined} data-now={p.order === order || undefined} />
          ))}
        </div>
        <span className="quiet small">
          {order + 1} of {plan.length}
        </span>
        <span className="trials-hurry" role="status">
          {hurry ? `${WARN} seconds left` : ""}
        </span>
        <span className="spacer" />
        <button type="button" className="meta-btn" onClick={onStop}>
          Stop for now
        </button>
      </div>
      <h2 ref={heading} tabIndex={-1} className="trials-question" key={`${order} ${over ?? ""}`}>
        {over === "late" ? "Time ran out" : over === "broken" ? "This question could not be drawn" : task.question}
      </h2>
      {over ? (
        <>
          <p className="trials-note">{over === "late" ? "It counts as not answered. There are more to come." : "It is left out of the results. What you have answered is kept."}</p>
          <div className="trials-acts">
            <button type="button" className="primary trials-go" onClick={next}>
              {order + 1 < plan.length ? "Next question" : "See how it went"}
            </button>
          </div>
        </>
      ) : step.at === "read" ? (
        room ? (
          <button type="button" className="primary trials-go" disabled={!variant} onClick={show}>
            Show the figures
          </button>
        ) : (
          <NoRoom />
        )
      ) : (
        <>
          <div
            className="catalog-stage trials-stage"
            ref={figures}
            tabIndex={-1}
            role="group"
            aria-label="Figures"
            inert={step.at === "sure"}
            onClickCapture={(e) => {
              if ((e.target as Element).closest("summary, button")) opened.current = true;
            }}
          >
            <Layout
              variant={variant!}
              task={task}
              theme={theme}
              motion="none"
              onBroken={() => {
                if (step.at !== "look") return;
                end(step.opening, "broken");
                setStep({ at: "over", why: "broken" });
              }}
            />
          </div>
          {step.at === "look" ? (
            <div className="trials-options" role="group" aria-label="Your answer">
              {task.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => {
                    const given = end(step.opening, "answered", { answer: o, seconds: Math.min(watch.current?.seconds() ?? 0, EXPERIMENT.limit), elapsed: watch.current?.elapsed() ?? 0 });
                    setStep({ at: "sure", given });
                  }}
                >
                  {o}
                </button>
              ))}
              <button
                type="button"
                className="trials-cannot"
                onClick={() => {
                  end(step.opening, "gave-up");
                  next();
                }}
              >
                I can’t tell
              </button>
            </div>
          ) : step.at === "sure" ? (
            <HowSure
              answer={step.given.answer!}
              onSay={(sure) => {
                onBook(close({ ...step.given, sure }));
                next();
              }}
            />
          ) : null}
        </>
      )}
    </section>
  );
}

function HowSure({ answer, onSay }: { answer: string; onSay: (sure: Sure) => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <div className="trials-asked">
      <p ref={ref} tabIndex={-1} id="trials-sure">
        You said {answer}. How sure are you?
      </p>
      <div className="trials-options" role="group" aria-labelledby="trials-sure">
        {SURE.map(([id, label]) => (
          <button key={id} type="button" onClick={() => onSay(id)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

const ENDED: { readonly [E in Ended]: string } = { answered: "", "gave-up": "You could not tell", late: "Time ran out", left: "You left this one", broken: "It could not be drawn" };

function Done({ plan, mine, headed, onAnother, onResults }: { plan: ReturnType<typeof planSession>; mine: readonly Exposure[]; headed: RefObject<HTMLHeadingElement | null>; onAnother: () => void; onResults: () => void }) {
  const rows = plan.map((p) => {
    const e = mine.find((a) => a.order === p.order);
    return { p, e, right: e?.ended === "answered" && p.task.right.includes(e.answer!) };
  });
  return (
    <section className="trials-done" aria-labelledby="trials-done">
      <h3 id="trials-done" ref={headed} tabIndex={-1} className="trials-question">
        {rows.filter((r) => r.right).length} of {rows.length} right
      </h3>
      <p className="trials-note">This says how the questions went, not which layout is better. That takes hundreds of people.</p>
      <div className="trials-acts">
        <button type="button" className="primary trials-go" onClick={onAnother}>
          Answer eight more
        </button>
        <button type="button" className="trials-go" onClick={onResults}>
          See the results
        </button>
      </div>
      <ol className="trials-list">
        {rows.map(({ p, e, right }) => (
          <li key={p.order}>
            <span className="trials-mark" data-right={right || undefined}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d={right ? "M3.5 8.5l3 3 6-7" : "M4.5 4.5l7 7M11.5 4.5l-7 7"} />
              </svg>
              <span className="trials-sr">{right ? "Right" : "Not right"}</span>
            </span>
            <div>
              <p>{p.task.question}</p>
              <p className="quiet">
                {right ? `${e!.answer}, in ${e!.seconds} seconds.` : `${e?.ended === "answered" ? `You said ${e.answer}` : ENDED[e?.ended ?? "left"]}. It was ${p.task.right.join(" or ")}.`} {p.arm === CONTROL ? "A chart" : "A table"}.
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- Layouts ---------- */

const ADDS = { share: "each one’s share", total: "a total", pick: "the highest or lowest, named" };
const ROW = 46;
interface Placed {
  readonly variant: Variant;
  readonly depth: number;
  readonly row: number;
}
/** Every layout beside the one it was made from, in the order the tree is read. A row belongs to each that nothing was made from. */
function place({ root, others }: Variants): Placed[] {
  const out: Placed[] = [];
  let free = 0;
  const visit = (variant: Variant, depth: number): number => {
    const at = out.push({ variant, depth, row: 0 }) - 1;
    const rows = others.filter((v) => v.decision.parent === variant.decision.id).map((v) => visit(v, depth + 1));
    const row = rows.length > 0 ? (rows[0]! + rows.at(-1)!) / 2 : free++;
    out[at] = { variant, depth, row };
    return row;
  };
  if (root) visit(root, 0);
  return out;
}

function Layouts({ theme }: { theme: Theme }) {
  const [kind, setKind] = useState<Kind>("find");
  const [seed, setSeed] = useState(1);
  const task = useMemo(() => taskOf(kind, `shown ${seed}`), [kind, seed]);
  const [made, setMade] = useState<{ readonly task: Task; readonly all: Variants }>();
  const [picked, setPicked] = useState<string>();
  useEffect(() => {
    let stale = false;
    void variantsOf(task.control, { catalog: everything, data: task.data, depth: 2, max: 12, ...(task.focus ? { focus: task.focus } : {}) }).then((all) => {
      if (stale) return;
      setMade({ task, all });
      setPicked(all.root?.decision.id);
    });
    return () => {
      stale = true;
    };
  }, [task]);
  const placed = useMemo(() => (made ? place(made.all) : []), [made]);
  const at = new Map(placed.map((p) => [p.variant.decision.id, p]));
  const shown = at.get(picked ?? "");
  const path = new Set<string>();
  for (let p = shown; p; p = at.get(p.variant.decision.parent ?? "")) path.add(p.variant.decision.id);
  const tall = (Math.max(0, ...placed.map((p) => p.row)) + 1) * ROW;
  const refused = made?.all.refused.filter((r) => r.on === picked) ?? [];
  const d = shown?.variant.decision;

  return (
    <div className="trials-layouts">
      <div className="trials-pick">
        <div className="seg" role="group" aria-label="Kind of question">
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {KIND[k]}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button type="button" className="meta-btn" onClick={() => setSeed((n) => n + 1)}>
          Other figures
        </button>
      </div>
      {made ? <h3 className="trials-question">{made.task.question}</h3> : null}

      <div className="trials-graph" role="group" aria-label="Layouts, each after the one it was made from" style={{ "--tall": `${tall}px` } as CSSProperties}>
        <svg aria-hidden="true" viewBox={`0 0 100 ${tall}`} preserveAspectRatio="none">
          {placed.flatMap((p) => {
            const from = at.get(p.variant.decision.parent ?? "");
            if (!from) return [];
            // A layout is 28 wide and the next column starts at 36, as in the stylesheet. The line crosses the gap.
            const [x1, x2, y1, y2] = [from.depth * 36 + 28, p.depth * 36, from.row * ROW + ROW / 2, p.row * ROW + ROW / 2];
            const mid = (x1 + x2) / 2;
            return [<path key={p.variant.decision.id} d={`M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`} data-on={path.has(p.variant.decision.id) || undefined} />];
          })}
        </svg>
        {placed.map((p) => {
          const step = p.variant.decision.steps.at(-1);
          const id = p.variant.decision.id;
          return (
            <button key={id} type="button" aria-pressed={id === picked} data-on={path.has(id) || undefined} title={step ? saysOf(step.rewrite) : "What every other layout is measured against"} onClick={() => setPicked(id)} style={{ "--depth": p.depth, "--y": `${p.row * ROW}px` } as CSSProperties}>
              {step ? SHORT[step.rewrite] : "Fixed layout"}
            </button>
          );
        })}
      </div>

      {shown && d && made ? (
        <>
          <div className="catalog-stage trials-stage">
            <Layout variant={shown.variant} task={made.task} theme={theme} />
          </div>
          <div className="trials-two">
            <section aria-labelledby="trials-kept">
              <div className="block-head">
                <h3 id="trials-kept">Checked</h3>
                <span className="spacer" />
                <CopyButton text={JSON.stringify(d, null, 2)} label="Copy the record" />
              </div>
              <ul className="trials-checks">
                <Check>All {plural(d.facts, "fact")} kept and no other added: names, figures, units, headings</Check>
                <Check>{d.reorders ? "The rows are in another order, and the record says so" : "The rows are in the same order"}</Check>
                <Check>{d.adds.length === 0 ? "It points nothing out that the fixed layout does not" : `It also gives ${d.adds.map((a) => ADDS[a]).join(" and ")}, and the record says so`}</Check>
                <Check>It passes every check an answer from a model has to pass</Check>
              </ul>
              <p className="catalog-note">
                The same facts can be easier or harder to read. That is what a trial finds out. Record <code>{d.id.slice(0, 12)}</code>
              </p>
            </section>
            <section aria-labelledby="trials-not">
              <div className="block-head">
                <h3 id="trials-not">Not made from this one</h3>
              </div>
              {refused.length === 0 ? <p className="catalog-note">{shown.depth < 2 ? "Every rule that fits it was used." : "The page stops here, two changes from the fixed layout."}</p> : null}
              <ul className="trials-refused">
                {refused.map((r) => (
                  <li key={`${r.rewrite} ${r.part}`}>
                    <strong>{SHORT[r.rewrite]}</strong> {r.why}.
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

const Check = ({ children }: { children: ReactNode }) => (
  <li>
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
    <span>{children}</span>
  </li>
);

/* ---------- Results ---------- */

const points = (n: number) => Math.abs(Math.round(n * 100));
function verdict(c: Comparison): string {
  if (c.says === "pilot") return "Pilot, no result";
  if (c.says === "too-many-left") return "Too many left half way to say";
  if (!c.gain) return "Not enough people yet";
  const { low, high } = c.gain;
  if (c.says === "better") return `Better: ${points(low)} to ${points(high)} more right in every hundred`;
  if (c.says === "worse") return `Worse: ${points(high)} to ${points(low)} fewer right in every hundred`;
  return `No difference shown: from ${points(low)} fewer right to ${points(high)} more in every hundred`;
}
const tallied = (t: Tally) => (t.asked === 0 ? "Not seen yet" : `${t.right} of ${t.asked} right${t.seconds === undefined ? "" : `, ${t.seconds.toFixed(1)} s`}`);

function Results({ book, onBook, onStart }: { book: Book; onBook: (b: Book) => void; onStart: () => void }) {
  const [added, setAdded] = useState<readonly unknown[]>([]);
  const [said, setSaid] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [firstRound, setFirstRound] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [all, setAll] = useState<Report>();
  useEffect(() => {
    let stale = false;
    void report([...book.answers, ...added], { catalog: everything, firstRound }).then((r) => stale || setAll(r));
    return () => {
      stale = true;
    };
  }, [book.answers, added, firstRound]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: "parergon-trials", version: 1, experiment: EXPERIMENT.id, answers: book.answers }, null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `parergon-trials-${book.person?.slice(0, 8)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const add = async (files: readonly File[]) => {
    const read = await Promise.all(files.map(async (f) => readExport(await f.text())));
    const good = read.filter((r) => r !== undefined);
    const next = [...added, ...good.flat()];
    const [before, now] = await Promise.all([added, next].map((more) => report([...book.answers, ...more], { catalog: everything }))) as [Report, Report];
    const [unread, out] = [read.length - good.length, now.refused.length - before.refused.length];
    setAdded(next);
    setSaid([`${plural(now.answers - before.answers, "answer")} added`, out > 0 ? `${plural(out, "answer")} left out. ${now.refused.at(-1)!}` : "", unread > 0 ? `${plural(unread, "file")} could not be read` : ""].filter(Boolean).join(". "));
  };

  if (!all) return null;
  const { ended } = all;
  return (
    <div className="trials-results">
      <section aria-labelledby="trials-total">
        <h3 id="trials-total" className="trials-question">
          {all.answers === 0 ? "No answers yet" : `${plural(all.answers, "answer")} from ${plural(all.people, "person", "people")}`}
        </h3>
        <p className="trials-note">
          {EXPERIMENT.stage === "pilot"
            ? `This is a pilot, so it names no layout as better, whatever the figures below look like. The study after it will need ${PEOPLE_NEEDED.toLocaleString("en-US")} people, and one person counts once, however many questions they answer.`
            : `Nothing is said about a layout until ${PEOPLE_NEEDED.toLocaleString("en-US")} people have seen both. After that the range says how large the difference may be, and it may be read at any time.`}
        </p>
        {all.answers === 0 ? null : (
          <p className="trials-note">
            Answered {ended.answered}, could not tell {ended["gave-up"]}, ran out of time {ended.late}, left {ended.left}, not drawn {ended.broken}.
          </p>
        )}
        {isKept() ? null : <p className="trials-note">This browser keeps nothing for this page, so your answers go when you close it. Export them first.</p>}
        <div className="trials-acts">
          {deleting ? (
            <>
              <button
                type="button"
                className="trials-go trials-delete"
                onClick={() => {
                  onBook(forget());
                  setDeleting(false);
                  setSaid("Your answers are deleted");
                }}
              >
                Delete {plural(book.answers.length, "answer")} for good
              </button>
              <button type="button" className="trials-go" onClick={() => setDeleting(false)}>
                Keep them
              </button>
            </>
          ) : (
            <>
              {book.answers.length === 0 ? (
                <button type="button" className="primary trials-go" onClick={onStart}>
                  Take part
                </button>
              ) : (
                <button type="button" className="primary trials-go" onClick={download}>
                  Export my answers
                </button>
              )}
              <button type="button" className="trials-go" onClick={() => file.current?.click()}>
                Add exported files
              </button>
              {book.answers.length === 0 ? null : (
                <button type="button" className="trials-go" onClick={() => setDeleting(true)}>
                  Delete my answers
                </button>
              )}
            </>
          )}
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            multiple
            hidden
            onChange={(e) => {
              void add([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>
        <p className="quiet small trials-said" role="status">
          {said}
        </p>
      </section>
      <div className="seg trials-rounds" role="group" aria-label="Answers to count">
        <button type="button" aria-pressed={!firstRound} onClick={() => setFirstRound(false)}>
          Every round
        </button>
        <button type="button" aria-pressed={firstRound} onClick={() => setFirstRound(true)} title="People are better at it later, and those who come back are not like those who do not">
          First rounds only
        </button>
      </div>
      <section aria-labelledby="trials-which">
        <h3 id="trials-which" className="trials-kind">
          Chart or table
        </h3>
        <ul className="trials-rows">
          {all.comparisons.map((c) => (
            <li key={c.kind}>
              <p className="trials-row">
                <strong>{KIND[c.kind]}</strong>
                <span data-says={c.says}>{verdict(c)}</span>
              </p>
              <dl>
                <div>
                  <dt>As a chart</dt>
                  <dd>{tallied(c.control)}</dd>
                </div>
                <div>
                  <dt>As a table</dt>
                  <dd>{tallied(c.other)}</dd>
                </div>
                <div>
                  <dt>People who saw both</dt>
                  <dd>
                    {c.people.toLocaleString("en-US")}
                    {c.half > 0 ? `, and ${plural(c.half, "pair")} left half done` : ""}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
