"use client";
/** Cards for support, food, health, property, learning, sales, events and teams. */
import { useEffect, useId, useRef, useState } from "react";
import { formatDate, formatNumber } from "../catalog/format.js";
import { Icon } from "../icons.js";
import { isNumber, percent, plural, tidy, vars } from "../sets/shared.js";
import { words } from "../statement.js";
import { any, Bar, Big, Dropped, Facts, figure, flag, Head, inColumn, daysBetween, lasting, list, many, moment, near, num, one, Picture, Pill, price, Quiet, text, unread } from "./card.js";

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** The first letters of the first and last name. */
const initials = (name: string) => {
  const all = name.trim().split(/\s+/);
  const letters = all.filter((p) => /^[\p{L}\p{N}]/u.test(p));
  const parts = letters.length > 0 ? letters : all;
  return [...new Set([parts[0], parts[parts.length - 1]])].map((p) => [...(p ?? "")][0] ?? "").join("").toUpperCase();
};
const Face = ({ name }: { readonly name: string }) => (
  <i className="prg-o-face" aria-hidden="true">
    {initials(name)}
  </i>
);

/* Support --------------------------------------------------------------------------------------- */

const MESSAGE = { text: text(["body", "message", "content"], true), from: text(["author", "name", "sender"]), when: text(["at", "time", "date", "createdAt", "timestamp"]), ours: flag(["agent", "mine", "staff", "outbound"]) };

const Case = one(
  "Case",
  "A support request and what was said. messages: {from, text, when, ours: true for your side}.",
  { subject: text(["title", "name"], true), number: text(["id", "ticket", "ticketId", "ticketNumber", "case", "caseId", "caseNumber"]), status: text(["state"]), priority: text(["severity"]), customer: text(["requester", "from"]), owner: text(["assignee", "agent"]), opened: text(["created", "createdAt", "date"]), messages: list(["thread", "replies", "comments"], false, MESSAGE) },
  (r, { id, read }) => {
    const opened = r.opened === undefined ? undefined : moment(r.opened);
    const said = (r.messages ?? []).map((m) => read(m, MESSAGE)).filter((m) => m.text !== undefined);
    return (
      <>
        <Head id={id} over={r.number} name={r.subject} aside={r.status ? <Pill tone={/^(solved|closed|resolved|done)$/i.test(r.status) ? "good" : undefined}>{capital(words(r.status))}</Pill> : null} />
        <Facts of={[["Priority", r.priority && capital(r.priority)], ["Customer", r.customer], ["With", r.owner], ["Opened", opened?.text]]} />
        {said.length > 0 ? (
          <ol className="prg-case-talk">
            {said.map((m, i) => (
              <li key={i} data-ours={m.ours === true || undefined}>
                <small>
                  {m.from}
                  {m.when ? <bdi>{moment(m.when, opened?.year).text}</bdi> : null}
                </small>
                <p>{m.text}</p>
              </li>
            ))}
          </ol>
        ) : null}
        <Dropped count={(r.messages ?? []).length - said.length} what="message" />
      </>
    );
  },
);

const Uptime = many(
  "Uptime",
  "How each service held up, day by day. days: a list of percentages, oldest first; null for a day without a reading.",
  { name: text(["service", "system"], true), days: list(["history", "uptime"], true) },
  (rows, { title, id, hides }) => {
    const level = (v: unknown) => (!isNumber(v) ? "none" : v >= 100 ? "full" : v >= 99 ? "most" : "low");
    const all = rows.map((r) => ({ name: r.name!, days: r.days!.slice(-90).map(figure), known: r.days!.slice(-90).map(figure).filter(isNumber) }));
    const last = all.map((r) => level(r.days[r.days.length - 1]));
    const [down, unknown] = ["low", "none"].map((l) => last.filter((x) => x === l).length) as [number, number];
    const says = down ? `${plural(down, "service")} below 99% on the last day` : unknown ? `No reading for ${plural(unknown, "service")} on the last day` : last.every((l) => l === "full") ? "All at 100% on the last day" : "All at 99% or more on the last day";
    const adds = !hides(["days"]);
    return (
      <>
        <Head id={id} name={title ?? "Service status"} aside={<Pill tone={down ? "bad" : unknown ? undefined : "good"}>{says}</Pill>} />
        <ul className="prg-uptime-rows">
          {all.map((r, i) => (
            <li key={i}>
              <span>{r.name}</span>
              <strong>{!adds || r.known.length === 0 ? "No value" : formatNumber(Math.floor((100 * r.known.reduce((n, v) => n + v, 0)) / r.known.length) / 100, "%")}</strong>
              <span className="prg-uptime-days" aria-hidden="true">
                {r.days.map((d, n) => (
                  <i
                    key={n}
                    data-level={level(d)}
                    data-read={adds ? `${n === r.days.length - 1 ? "Last day" : `${plural(r.days.length - 1 - n, "day")} before`}: ${isNumber(d) ? formatNumber(d, "%") : "no reading"}` : undefined}
                    style={vars({ "--prg-i": n, "--prg-at": (n + 0.5) / r.days.length })}
                  />
                ))}
              </span>
              <span className="prg-sr">{`${plural(r.days.filter((d) => isNumber(d) && d < 100).length, "day")} of ${r.days.length} below 100%`}</span>
            </li>
          ))}
        </ul>
        <p className="prg-uptime-key" aria-hidden="true">
          <i data-level="full" /> 100% <i data-level="most" /> <bdi>99% or more</bdi> <i data-level="low" /> Less
        </p>
      </>
    );
  },
);

/* Food ------------------------------------------------------------------------------------------ */

const PART = { name: text(["ingredient", "item"], true), amount: num(["quantity", "qty"]), unit: text(["measure"]) };
const FRACTIONS: readonly (readonly [number, string])[] = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
/** As a cook would say it: 1½, not 1.5, and 337, not 337.5 of something weighed. */
function measure(n: number) {
  if (n >= 20) return formatNumber(Math.round(n));
  const near = FRACTIONS.find(([f]) => Math.abs((n % 1) - f) < 0.02);
  return near ? `${Math.floor(n) || ""}${near[1]}` : formatNumber(Math.round(10 * n) / 10 || tidy(Math.round(100 * n) / 100));
}

function Cook({ serves, parts, steps }: { readonly serves: number | undefined; readonly parts: readonly { name?: string | undefined; amount?: number | undefined; unit?: string | undefined }[]; readonly steps: readonly string[] }) {
  const most = Math.max(99, serves ?? 1);
  const [people, setPeople] = useState(serves ?? 1);
  const [ready, setReady] = useState<ReadonlySet<number>>(new Set());
  const times = serves ? people / serves : 1;
  return (
    <>
      <div className="prg-recipe-for">
        <h4>Ingredients</h4>
        {serves ? (
          <div role="group" aria-label="Servings">
            <button type="button" aria-label="Fewer" aria-disabled={people <= 1 || undefined} onClick={() => setPeople(Math.max(1, people - 1))}>
              <Icon name="flat" />
            </button>
            <output>
              <bdi>{plural(people, "serving")}</bdi>
            </output>
            <button type="button" aria-label="More" aria-disabled={people >= most || undefined} onClick={() => setPeople(Math.min(most, people + 1))}>
              <Icon name="plus" />
            </button>
          </div>
        ) : null}
      </div>
      <ul className="prg-recipe-parts">
        {parts.map((p, i) => (
          <li key={i}>
            <button
              type="button"
              aria-pressed={ready.has(i)}
              onClick={() => {
                const next = new Set(ready);
                if (!next.delete(i)) next.add(i);
                setReady(next);
              }}
            >
              <i aria-hidden="true">
                <Icon name="check" />
              </i>
              <span>{p.name}</span>
              {p.amount === undefined ? null : (
                <strong>
                  {measure(p.amount * times)} {p.unit}
                </strong>
              )}
            </button>
          </li>
        ))}
      </ul>
      {steps.length > 0 ? (
        <>
          <h4>Method</h4>
          <ol className="prg-recipe-steps">
            {steps.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        </>
      ) : null}
    </>
  );
}

const Recipe = one(
  "Recipe",
  "Something to cook. The reader changes the servings and the amounts follow. ingredients: {name, amount, unit}; steps: a list of text.",
  { name: text(["title", "dish"], true), ingredients: list(["items"], true), serves: num(["servings", "yield", "portions"]), minutes: num(["totalMinutes"]), steps: list(["method", "instructions", "directions"]), note: text(["description", "summary"]), image: text(["imageUrl", "photo"]) },
  (r, { id, read }) => {
    const parts = r.ingredients!.map((p) => (typeof p === "string" ? { name: p } : read(p, PART))).filter((p) => p.name !== undefined);
    const steps = (r.steps ?? []).map((t) => (typeof t === "string" ? t : read(t, { text: text(["step", "description"]) }).text)).filter((t) => t !== undefined);
    return (
      <>
        <Picture src={r.image} alt={r.name!} />
        <Head id={id} name={r.name} under={r.note} aside={r.minutes === undefined ? null : <Pill>{lasting(r.minutes)}</Pill>} />
        <Cook key={`${r.serves} ${parts.map((p) => p.name).join()}`} serves={r.serves !== undefined && r.serves >= 1 && Number.isInteger(r.serves) ? r.serves : undefined} parts={parts} steps={steps} />
        <Dropped count={r.ingredients!.length - parts.length} what="ingredient" />
      </>
    );
  },
  "interactive",
);

const NUTRIENT = { name: text(["nutrient"], true), amount: num(["value"], true), unit: text(), daily: num(["dailyValue", "percent", "dv"]) };

const Nutrition = one(
  "Nutrition",
  "What is in a serving. nutrients: {name, amount, unit, daily: % of a day}.",
  { calories: num(["kcal"], true), nutrients: list(["items"], true), name: text(["food", "title"]), serving: text(["servingSize"]) },
  (r, { title, id, read }) => {
    const rows = r.nutrients!.map((n) => read(n, NUTRIENT)).filter((n) => n.name !== undefined && n.amount !== undefined);
    return (
      <>
        <Head id={id} name={title ?? r.name ?? "Nutrition"} under={r.serving ? `In ${r.serving}` : "In a serving"} />
        <p className="prg-nutrition-energy">
          <Big>{formatNumber(r.calories!)}</Big>
          <bdi className="prg-o-quiet">calories</bdi>
        </p>
        <ul className="prg-budget-rows">
          {rows.map((n, i) => (
            <li key={i}>
              <span>
                {n.name} <strong>{price(n.amount!, n.unit)}</strong>
              </span>
              {n.daily === undefined ? null : (
                <>
                  <span className="prg-budget-says">
                    <bdi>{formatNumber(n.daily, "%")} of a day</bdi>
                  </span>
                  <Bar share={n.daily / 100} i={i} />
                </>
              )}
            </li>
          ))}
        </ul>
        <Dropped count={r.nutrients!.length - rows.length} what="nutrient" />
      </>
    );
  },
);

const Menu = many(
  "Menu",
  "Dishes, services or anything with a price list, by section.",
  { name: text(["dish", "item", "title", "service"], true), price: num(["amount"], true), section: text(["category", "course", "group"]), note: text(["description"]), tags: list(["labels", "diet"]) },
  (rows, { title, unit, unitOf, mixed, id }) => {
    const money = inColumn(rows.map((r) => r.price!), unit);
    return (
    <>
      <Head id={id} name={title ?? "Menu"} />
      {[...new Set(rows.map((r) => r.section ?? ""))].map((section) => (
        <section key={section}>
          {section ? <h4>{section}</h4> : null}
          <ul className="prg-menu-rows">
            {rows
              .filter((r) => (r.section ?? "") === section)
              .map((r, i) => (
                <li key={i}>
                  <span>{r.name}</span>
                  <i aria-hidden="true" />
                  <strong>{mixed ? price(r.price!, unitOf(r)) : money(r.price!)}</strong>
                  {r.note || r.tags?.length ? (
                    <p>
                      {r.note}
                      {[...new Set(r.tags)].filter((t): t is string => typeof t === "string").map((t) => <Pill key={t}>{t}</Pill>)}
                    </p>
                  ) : null}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
    );
  },
);

/* Health ---------------------------------------------------------------------------------------- */

const Vitals = many(
  "Vitals",
  "Readings against the range you give for each: low and high. It says only where a reading lies, never what it means.",
  { name: text(["test", "measure", "label"], true), value: num(["reading", "result"], true), unit: text(), low: num(["min", "from"]), high: num(["max", "to"]), taken: text(["date", "at", "when"]) },
  (rows, { title, id }) => (
    <>
      <Head id={id} name={title ?? "Readings"} />
      <ul className="prg-vitals-rows">
        {rows.map((r, i) => {
          const ranged = r.low !== undefined && r.high !== undefined && r.high > r.low;
          const where = !ranged ? undefined : r.value! < r.low! ? "Below the range" : r.value! > r.high! ? "Above the range" : "In the range";
          // The range takes the middle half; a reading far outside stops at the edge.
          const at = ranged ? Math.min(0.98, Math.max(0.02, 0.25 + (0.5 * (r.value! - r.low!)) / (r.high! - r.low!))) : 0;
          return (
            <li key={i}>
              <span>
                {r.name}
                {r.taken ? <small>{moment(r.taken).text}</small> : null}
              </span>
              <strong>{price(r.value!, r.unit)}</strong>
              {ranged ? (
                <>
                  <span className="prg-vitals-band" aria-hidden="true" data-out={where !== "In the range" || undefined} style={vars({ "--prg-share": at })}>
                    <i />
                  </span>
                  <small>
                    {where}, {price(r.low!)} to {price(r.high!)}
                  </small>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  ),
);

const PARTS = [["Morning", 4], ["Midday", 11], ["Evening", 16], ["Night", 21]] as const;

const Doses = many(
  "Doses",
  "What to take and when. times: a list of HH:MM. Give frequency when it is not every day.",
  { name: text(["medicine", "medication", "drug", "supplement"], true), times: list(["at", "schedule"], true), dose: text(["amount", "strength"]), unit: text(), frequency: text(["often"]), note: text(["instructions"]) },
  (rows, { title, id, whole, hides }) => {
    // "Weekly" left out in silence would read as every day.
    const lost = (r: (typeof rows)[number]) => ([["dose", "Dose"], ["unit", "Unit"], ["frequency", "How often"], ["note", "Instructions"]] as const).filter(([k]) => unread(r, k)).map(([, name]) => `${name} not available`);
    const doseOf = (r: (typeof rows)[number]) => [r.dose && r.unit && /^[\d.]+$/.test(r.dose) ? `${r.dose} ${r.unit}` : r.dose, r.frequency && capital(r.frequency), r.note, ...lost(r)].filter(Boolean).join(". ");
    const part = (clock: string) => {
      const h = Number(clock.slice(0, 2));
      return h < 4 ? "Night" : [...PARTS].reverse().find(([, from]) => h >= from)![0];
    };
    const every = rows.flatMap((r) => (r.times!.length === 0 ? [{ r, given: "no time", t: undefined }] : r.times!.map((t) => ({ r, given: typeof t === "string" ? t : "a time that cannot be read", t: typeof t === "string" ? moment(t).clock : undefined }))));
    const all = every.flatMap((x) => (x.t === undefined ? [] : [{ r: x.r, t: x.t }]));
    const unclear = every.filter((x) => x.t === undefined);
    // "Nothing" is said only when every time is known.
    const sure = whole && unclear.length === 0 && !hides(["times"]);
    return (
      <>
        <Head id={id} name={title ?? "What to take"} under={sure ? plural(all.length, "dose") : undefined} />
        <ol className="prg-doses-day">
          {PARTS.map(([name]) => {
            const here = all.filter((x) => part(x.t) === name).sort((a, b) => a.t.localeCompare(b.t));
            return (
              <li key={name} data-none={here.length === 0 || undefined}>
                <h4>{name}</h4>
                {here.length === 0 ? <p>{sure ? "Nothing" : "See below"}</p> : null}
                {here.map((x, i) => (
                  <div key={i}>
                    <bdi>{x.t}</bdi>
                    <strong>{x.r.name}</strong>
                    {doseOf(x.r) ? <small><bdi>{doseOf(x.r)}</bdi></small> : null}
                  </div>
                ))}
              </li>
            );
          })}
        </ol>
        {unclear.length > 0 ? (
          <ul className="prg-doses-also">
            {unclear.map((x, i) => (
              <li key={i}>
                <strong>{x.r.name}</strong>, {x.given}
                {doseOf(x.r) ? `. ${doseOf(x.r)}` : ""}
              </li>
            ))}
          </ul>
        ) : hides(["times"]) ? <p className="prg-x-note">A time here is withheld or still loading.</p> : null}
      </>
    );
  },
  "planning",
);

/* Property -------------------------------------------------------------------------------------- */

const Listing = one(
  "Listing",
  "A home or space for sale or rent. It works out the price for each unit of area.",
  { address: text(["name", "title", "street"], true), price: num(["rent", "askingPrice"], true), beds: num(["bedrooms"]), baths: num(["bathrooms"]), area: num(["size", "sqft", "sqm"]), areaUnit: text(), period: text(["per"]), city: text(["location", "neighbourhood", "neighborhood"]), kind: text(["type"]), note: text(["description"]), image: text(["imageUrl", "photo"]) },
  (r, { unit, id }) => {
    const square = r.areaUnit ?? "";
    return (
      <>
        <Picture src={r.image} alt={r.address!} />
        <div className="prg-o-lead">
        <Head id={id} over={[r.kind, r.city].filter(Boolean).join(", ")} name={r.address} under={r.note} />
        <p className="prg-o-price">
          <Big>{price(r.price!, unit)}</Big>
          {r.period ? <bdi className="prg-o-quiet">a {r.period}</bdi> : null}
        </p>
        </div>
        <Facts of={[["Beds", r.beds === undefined ? undefined : formatNumber(r.beds)], ["Baths", r.baths === undefined ? undefined : formatNumber(r.baths)], ["Area", r.area === undefined ? undefined : formatNumber(r.area, square)], [`Per ${square || "unit of area"}`, r.area && r.area > 0 ? price(near(r.price! / r.area), unit) : undefined]]} />
      </>
    );
  },
);

function Terms({ price: whole, deposit, rate, years, unit }: { readonly price: number; readonly deposit: number; readonly rate: number; readonly years: number; readonly unit: string | undefined }) {
  const id = useId();
  const [paid, setPaid] = useState(deposit);
  const [over, setOver] = useState(years);
  const step = 10 ** Math.max(0, Math.floor(Math.log10(whole)) - 2);
  const [owed, months, monthly] = [Math.max(0, whole - Math.min(paid, whole)), Math.round(over * 12), rate / 1200];
  const each = monthly > 0 ? (owed * monthly) / (1 - (1 + monthly) ** -months) : owed / months;
  const interest = Math.max(0, each * months - owed);
  const range = (name: string, value: number, says: string, set: (n: number) => void, max: number, by: number, min = 0) => (
    <p className="prg-loan-set">
      <label htmlFor={`${id}${name}`}>{name}</label>
      <output htmlFor={`${id}${name}`}>
        <bdi>{says}</bdi>
      </output>
      <input id={`${id}${name}`} type="range" min={min} max={max} step={by} value={value} aria-valuetext={says} onChange={(e) => set(Number(e.target.value))} style={vars({ "--prg-share": max > min ? (value - min) / (max - min) : 0 })} />
    </p>
  );
  return (
    <>
      <p className="prg-o-price" aria-live="polite">
        <Big>{price(near(each), unit)}</Big>
        <bdi className="prg-o-quiet">a month</bdi>
      </p>
      {range("Deposit", Math.min(paid, whole), price(Math.min(paid, whole), unit), setPaid, whole, step)}
      {range("Over", over, plural(over, "year"), setOver, Math.max(40, years), Number.isInteger(years) ? 1 : 0.5, 1)}
      {owed > 0 ? (
        <div className="prg-loan-split" aria-hidden="true">
          <i style={vars({ "--prg-share": owed })} />
          <i style={vars({ "--prg-share": interest })} />
        </div>
      ) : null}
      <Facts of={[["Borrowed", price(tidy(owed), unit)], ["Interest", price(interest === 0 ? 0 : near(interest), unit)], ["Rate", price(rate, "%")]]} />
    </>
  );
}

const Loan = one(
  "Loan",
  "What a loan costs each month. The reader moves the deposit and the years. rate: % a year, fixed.",
  { price: num(["amount", "principal"], true), rate: num(["interestRate", "apr"], true), years: num(["termYears"], true), deposit: num(["downPayment", "down"]), name: text(["title"]) },
  (r, { title, unit, id }) =>
    r.price! > 0 && r.rate! >= 0 && r.years! >= 1 && Number.isInteger(r.years! * 2) ? (
      <>
        <Head id={id} name={title ?? r.name ?? "Monthly cost"} />
        <Terms key={`${r.price} ${r.deposit} ${r.years}`} price={r.price!} deposit={Math.max(0, r.deposit ?? 0)} rate={r.rate!} years={r.years!} unit={unit} />
        <p className="prg-x-note">Worked out here from a fixed rate. It is not an offer, and leaves out fees, tax and insurance.</p>
      </>
    ) : (
      <>
        <Head id={id} name={title ?? r.name ?? "Monthly cost"} />
        <p className="prg-value-state">These terms cannot be worked out</p>
      </>
    ),
  "interactive",
);

/* Learning -------------------------------------------------------------------------------------- */

interface Item {
  readonly question: string;
  readonly options: readonly string[];
  readonly right: number;
  readonly why: string | undefined;
}

function Round({ items }: { readonly items: readonly Item[] }) {
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState<readonly number[]>([]);
  const now = items[at];
  // The button that was pressed is gone, so what took its place is where reading goes on.
  const next = useRef<HTMLParagraphElement>(null);
  const was = useRef(at);
  useEffect(() => {
    if (was.current !== at) next.current?.focus();
    was.current = at;
  }, [at]);
  const mine = given[at];
  const score = given.filter((g, i) => g === items[i]!.right).length;
  if (!now) {
    return (
      <div className="prg-quiz-end">
        <p ref={next} tabIndex={-1}>
          <strong className="prg-o-big">
            {score} of {items.length}
          </strong>
          <bdi className="prg-o-quiet">right</bdi>
        </p>
        <button
          type="button"
          className="prg-button"
          data-variant="secondary"
          onClick={() => {
            setAt(0);
            setGiven([]);
          }}
        >
          Start again
        </button>
      </div>
    );
  }
  return (
    <div key={at} className="prg-quiz-item">
      <div className="prg-quiz-at" aria-hidden="true">
        {items.map((q, i) => (
          <i key={i} data-now={i === at || undefined} data-right={given[i] === undefined ? undefined : given[i] === q.right} />
        ))}
      </div>
      <p ref={next} tabIndex={-1} className="prg-quiz-question">{now.question}</p>
      <ul>
        {now.options.map((o, i) => {
          const shown = mine === undefined ? undefined : i === now.right ? "right" : i === mine ? "wrong" : "other";
          return (
            <li key={i}>
              <button type="button" data-shown={shown} aria-disabled={mine !== undefined || undefined} onClick={() => mine === undefined && setGiven([...given, i])}>
                <span>{o}</span>
                {shown === "right" || shown === "wrong" ? <Icon name={shown === "right" ? "check" : "cross"} /> : null}
                {shown === "right" ? <span className="prg-sr">, the right answer</span> : shown === "wrong" ? <span className="prg-sr">, your answer</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="prg-quiz-foot">
        {mine === undefined ? <Quiet>{`Question ${at + 1} of ${items.length}`}</Quiet> : null}
        <p role="status">{mine === undefined ? "" : `${mine === now.right ? "Right." : "Not quite."}${now.why ? ` ${now.why}` : ""}`}</p>
        {mine === undefined ? null : (
          <button type="button" className="prg-button" data-variant="primary" onClick={() => setAt(at + 1)}>
            {at + 1 < items.length ? "Next" : "See how you did"}
          </button>
        )}
      </div>
    </div>
  );
}

const Quiz = many(
  "Quiz",
  "Questions to answer, one at a time. options: a list of text; answer: the right one, as its text or its place from 0.",
  { question: text(["prompt", "q"], true), options: list(["choices", "answers"], true), answer: any(["correct", "correctAnswer", "solution"], true), why: text(["explanation", "because"]) },
  (rows, { title, id }) => {
    const items = rows.flatMap((r) => {
      const options = r.options!.filter((o) => typeof o === "string" || isNumber(o)).map(String);
      // The text first: options that are numbers may hold the answer as one of them.
      const named = options.indexOf(String(r.answer));
      const right = named >= 0 ? named : isNumber(r.answer) && options[r.answer] !== undefined ? r.answer : -1;
      return right < 0 ? [] : [{ question: r.question!, options, right, why: r.why }];
    });
    return (
      <>
        <Head id={id} name={title ?? "Check what you know"} />
        {items.length === 0 ? <p className="prg-value-state">No question here has its answer among its options</p> : <Round key={JSON.stringify(items)} items={items} />}
        {items.length > 0 ? <Dropped count={rows.length - items.length} what="question" /> : null}
      </>
    );
  },
  "interactive",
);

const LESSON = { name: text(["title", "lesson"], true), minutes: num(["durationMinutes"]), done: flag(["complete", "completed"]) };

const Course = one(
  "Course",
  "Lessons, and how much of them is left. lessons: {name, minutes, done}.",
  { name: text(["title", "course"], true), lessons: list(["modules", "units", "chapters"], true), teacher: text(["instructor", "author"]), note: text(["description"]) },
  (r, { id, hides, read }) => {
    const lessons = r.lessons!.map((l) => read(l, LESSON)).filter((l) => l.name !== undefined);
    const done = lessons.filter((l) => l.done === true).length;
    // With a lesson missing from the list, how far along it is cannot be said.
    const part = lessons.length === 0 || lessons.length < r.lessons!.length || lessons.some((l) => unread(l, "done")) || hides(["lessons"]) || hides(["name", "done", "minutes"], LESSON);
    const rest = lessons.filter((l) => l.done !== true);
    const left = !part && rest.every((l) => l.minutes !== undefined) ? rest.reduce((n, l) => n + l.minutes!, 0) : undefined;
    return (
      <>
        <Head id={id} over={r.teacher} name={r.name} under={r.note} aside={part ? null : <Pill tone={rest.length === 0 ? "good" : undefined}>{rest.length === 0 ? "Finished" : `${done} of ${lessons.length}`}</Pill>} />
        {part ? null : <Bar share={done / lessons.length} />}
        <ol className="prg-course-rows">
          {lessons.map((l, i) => (
            <li key={i} data-done={l.done === true || undefined} data-now={l === rest[0] || undefined}>
              <i aria-hidden="true">{l.done === true ? <Icon name="check" /> : i + 1}</i>
              <span>
                {l.name}
                {l.done === true ? <span className="prg-sr"> (done)</span> : l === rest[0] ? <small>Next</small> : null}
              </span>
              {l.minutes === undefined ? null : <bdi>{lasting(l.minutes)}</bdi>}
            </li>
          ))}
        </ol>
        {left !== undefined && left > 0 ? <Quiet>{lasting(left)} left</Quiet> : null}
        {lessons.length === 0 ? <p className="prg-value-state">No lessons</p> : null}
        <Dropped count={r.lessons!.length - lessons.length} what="lesson" />
      </>
    );
  },
  "planning",
);

/* Sales ----------------------------------------------------------------------------------------- */

const Pipeline = many(
  "Pipeline",
  "Deals by stage, with what each stage is worth. Stages keep the order they first appear in.",
  { name: text(["deal", "account", "company", "title"], true), stage: text(["status", "phase"], true), amount: num(["value", "worth"], true), owner: text(["rep"]), closes: text(["closeDate", "expected"]) },
  (rows, { title, unit, unitOf, mixed, whole, hides, id }) => {
    const adds = !mixed && whole && !hides(["amount"]);
    const sum = (of: typeof rows) => tidy(of.reduce((n, r) => n + r.amount!, 0));
    const stages = [...new Set(rows.map((r) => r.stage!))].map((name) => ({ name, deals: rows.filter((r) => r.stage === name).sort((a, b) => b.amount! - a.amount!) }));
    const most = Math.max(...stages.map((x) => sum(x.deals)), 0);
    return (
      <>
        <Head id={id} name={title ?? "Pipeline"} aside={adds ? <strong>{price(sum(rows), unit)}</strong> : null} />
        <ol className="prg-pipeline-stages">
          {stages.map((x, i) => (
            <li key={x.name}>
              <h4>
                {x.name} <span className="prg-count">{x.deals.length}</span>
              </h4>
              {adds ? (
                <>
                  <strong>{price(sum(x.deals), unit)}</strong>
                  <Bar share={most > 0 ? sum(x.deals) / most : 0} i={i} />
                </>
              ) : null}
              <p>{x.deals.slice(0, 3).map((d) => (mixed ? `${d.name} ${price(d.amount!, unitOf(d))}` : d.name)).join(", ")}{x.deals.length > 3 ? `, and ${x.deals.length - 3} more` : ""}</p>
            </li>
          ))}
        </ol>
        {mixed ? <p className="prg-x-note">{mixed}</p> : null}
      </>
    );
  },
);

const Person = one(
  "Person",
  "Someone to know or reach.",
  { name: text(["fullName", "displayName"], true), role: text(["title", "job", "position"]), company: text(["organisation", "organization", "team", "department"]), email: text(["mail"]), phone: text(["mobile", "telephone"]), place: text(["location", "city", "office"]), note: text(["bio", "about"]), since: text(["joined", "startDate"]), image: text(["avatar", "photo", "imageUrl"]) },
  (r, { id }) => (
    <>
      <div className="prg-person-top">
        {<Picture src={r.image} alt="" />}
        <Face name={r.name!} />
        <Head id={id} name={r.name} under={[r.role, r.company].filter(Boolean).join(", ")} />
      </div>
      {r.note ? <p>{r.note}</p> : null}
      <Facts of={[["Email", r.email], ["Phone", r.phone], ["Place", r.place], ["Since", r.since && (formatDate(r.since) ?? r.since)]]} />
    </>
  ),
);

/* Events ---------------------------------------------------------------------------------------- */

const Pass = one(
  "Pass",
  "A ticket to something: a concert, a match, a film.",
  { name: text(["event", "title"], true), date: text(["when", "starts", "start", "day"], true), time: text(["doors"]), venue: text(["place", "location"]), section: text(["block"]), row: text(), seat: text(), gate: text(["entrance"]), holder: text(["guest", "attendee"]), number: text(["ticket", "code", "id"]), price: num() },
  (r, { unit, id }) => {
    const at = moment(r.date);
    const [month, day] = (at.date ?? "").split(/[ ,]+/);
    return (
      <>
        <div className="prg-pass-top">
          {month && day ? (
            <p className="prg-pass-day">
              <small>{month}</small>
              <strong>{day}</strong>
            </p>
          ) : null}
          <Head id={id} over={r.venue} name={r.name} under={[at.year ? `${at.year}${at.clock ? `, ${[at.clock, at.utc].filter(Boolean).join(" ")}` : ""}` : at.text, r.time && r.time !== at.clock ? r.time : undefined].filter(Boolean).join(", ")} />
        </div>
        <div className="prg-o-stub">
          <Facts of={[["Gate", r.gate], ["Section", r.section], ["Row", r.row], ["Seat", r.seat], ["Guest", r.holder], ["Ticket", r.number], ["Price", r.price === undefined ? undefined : price(r.price, unit)]]} />
        </div>
      </>
    );
  },
);

const PERIOD = { name: text(["period", "quarter", "set", "half"]), home: num(["homeScore"], true), away: num(["awayScore"], true) };

const Match = one(
  "Match",
  "Two sides and the score. periods: {name, home, away}; when they do not add up to the score, it says so.",
  { home: text(["homeTeam", "team1"], true), away: text(["awayTeam", "team2"], true), homeScore: num(["score1"]), awayScore: num(["score2"]), status: text(["state"]), starts: text(["date", "kickoff", "time"]), venue: text(["place", "stadium"]), league: text(["competition", "tournament"]), periods: list(["quarters", "sets", "halves"]) },
  (r, { id, hides, read }) => {
    const played = r.homeScore !== undefined && r.awayScore !== undefined;
    const periods = (r.periods ?? []).map((p) => read(p, PERIOD)).filter((p) => p.home !== undefined && p.away !== undefined);
    const side = (who: "home" | "away") => {
      const [mine, theirs] = who === "home" ? [r.homeScore, r.awayScore] : [r.awayScore, r.homeScore];
      return (
        <p className="prg-match-side" data-ahead={(played && mine! > theirs!) || undefined}>
          <Face name={r[who]!} />
          <span>{r[who]}</span>
          {played ? <strong>{formatNumber(mine!)}</strong> : null}
        </p>
      );
    };
    const sums = periods.length > 0 && periods.length === r.periods!.length && !hides(["periods"]) && !hides(["home", "away"], PERIOD) && played && (tidy(periods.reduce((n, p) => n + p.home!, 0)) !== r.homeScore || tidy(periods.reduce((n, p) => n + p.away!, 0)) !== r.awayScore);
    const parts = (
      <table className="prg-match-periods">
        <thead>
          <tr>
            <td />
            {periods.map((p, i) => (
              <th key={i} scope="col">
                {p.name ?? i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(["home", "away"] as const).map((who) => (
            <tr key={who}>
              <th scope="row">
                <span aria-hidden="true">{initials(r[who]!)}</span>
                <span className="prg-sr">{r[who]}</span>
              </th>
              {periods.map((p, i) => (
                <td key={i} data-ahead={(who === "home" ? p.home! > p.away! : p.away! > p.home!) || undefined}>
                  {formatNumber(p[who]!)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
    return (
      <>
        {/* The sides are named just below, large: the heading is for those who move by headings. */}
        <h3 id={`${id}-h`} className="prg-sr">{`${r.home} and ${r.away}`}</h3>
        {r.league || r.venue || r.status || r.starts ? (
        <div className="prg-match-top">
          <Quiet>{[r.league, r.venue].filter(Boolean).join(", ")}</Quiet>
          {r.status || r.starts ? <Pill>{r.status ?? moment(r.starts).text}</Pill> : null}
        </div>
        ) : null}
        {side("home")}
        {side("away")}
        {periods.length > 0 ? (
          periods.length > 8 ? (
            <div className="prg-match-scroll" tabIndex={0} role="group" aria-labelledby={`${id}-h`}>
              {parts}
            </div>
          ) : (
            parts
          )
        ) : null}
        {sums ? <p className="prg-x-note">The parts do not add up to the score, as with sets or extra points.</p> : null}
        <Dropped count={(r.periods ?? []).length - periods.length} what="part" />
      </>
    );
  },
);

/* Teams ----------------------------------------------------------------------------------------- */

const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const SHIFT = { day: text(["date"], true), start: text(["from"], true), end: text(["to"], true) };

const Rota = many(
  "Rota",
  "Who works when. shifts: {day, start, end} with HH:MM; one that ends earlier than it starts runs past midnight. It adds up the hours.",
  { name: text(["person", "employee", "member"], true), shifts: list(["days", "schedule"], true), role: text(["job"]) },
  (rows, { title, id, hides, read }) => {
    const gone = hides(["shifts"]) || hides(["day", "start", "end"], SHIFT);
    const people = rows.map((r) => ({
      name: r.name!,
      role: r.role,
      given: r.shifts!.length,
      shifts: r.shifts!.flatMap((x) => {
        const v = read(x, SHIFT);
        const [from, to] = [moment(v.start), moment(v.end)];
        const [a, b, day] = [from.clock, to.clock, v.day ?? from.day];
        if (day === undefined || !a || !b) return [];
        const minute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
        const days = daysBetween(from.day, to.day);
        const long = minute(b) - minute(a) + 1440 * (days ?? (b < a ? 1 : 0));
        return long > 0 ? [{ day, a, b, long, days: days !== undefined && days > 1 ? days : 0 }] : [];
      }),
    }));
    const days = [...new Set(people.flatMap((p) => p.shifts.map((x) => x.day)))];
    const weekday = (d: string) => WEEK.indexOf(d.slice(0, 3).toLowerCase());
    if (days.every((d) => formatDate(d))) days.sort();
    else if (days.every((d) => weekday(d) >= 0)) days.sort((a, b) => weekday(a) - weekday(b));
    const hours = (minutes: number) => [minutes >= 60 || minutes === 0 ? `${Math.floor(minutes / 60)} h` : "", minutes % 60 ? `${minutes % 60} min` : ""].filter(Boolean).join(" ");
    return (
      <>
        <Head id={id} name={title ?? "Rota"} />
        <div className="prg-matrix-scroll prg-rota-scroll" tabIndex={0} role="group" aria-labelledby={`${id}-h`}>
          <table>
            <thead>
              <tr>
                <td />
                {days.map((d) => (
                  <th key={d} scope="col">
                    {formatDate(d, false) ?? d}
                  </th>
                ))}
                <th scope="col">In all</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p, i) => (
                <tr key={i}>
                  <th scope="row">
                    {p.name}
                    {p.role ? <small>{p.role}</small> : null}
                  </th>
                  {days.map((d) => (
                    <td key={d}>
                      {p.shifts
                        .filter((x) => x.day === d)
                        .map((x, n) => (
                          <bdi key={n} className="prg-rota-shift">
                            {x.a}
                            <br />
                            {x.b}
                            {x.days ? <sup>{`+${x.days}`}</sup> : null}
                          </bdi>
                        ))}
                    </td>
                  ))}
                  <td>
                    <strong>{gone || p.shifts.length < p.given ? "Not known" : hours(p.shifts.reduce((n, x) => n + x.long, 0))}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Dropped count={people.reduce((n, p) => n + p.given - p.shifts.length, 0)} what="shift" />
      </>
    );
  },
  "planning",
);

const CHOICE = { name: text(["option", "label", "choice", "title"], true), votes: num(["count"], true) };

const Poll = one(
  "Poll",
  "What people chose. It works out the shares and who is ahead. options: {name, votes}.",
  { question: text(["title", "name"], true), options: list(["choices", "answers", "results"], true, CHOICE), closes: text(["ends", "deadline"]) },
  (r, { id, hides, read }) => {
    const options = r.options!.map((o) => read(o, CHOICE)).filter((o) => o.name !== undefined && o.votes !== undefined && o.votes >= 0);
    // A share is of every vote, so it needs every count.
    const adds = options.length === r.options!.length && !hides(["options"]) && !hides(["votes", "name"], CHOICE);
    const whole = options.reduce((n, o) => n + o.votes!, 0);
    const most = Math.max(...options.map((o) => o.votes!), 0);
    const tie = adds && options.filter((o) => o.votes === most).length > 1;
    return (
      <>
        <Head id={id} name={r.question} under={[adds && plural(whole, "vote").replace(/^\d+/, formatNumber(whole)), r.closes && `closes ${moment(r.closes).text}`].filter(Boolean).join(", ")} aside={tie && whole > 0 ? <Pill>Tied</Pill> : null} />
        <ul className="prg-poll-rows">
          {options.map((o, i) => (
            <li key={i} data-ahead={(adds && o.votes === most && most > 0 && !tie) || undefined} style={vars({ "--prg-share": adds && whole > 0 ? o.votes! / whole : 0, "--prg-i": i })}>
              <span>{o.name}</span>
              <small>{formatNumber(o.votes!)}</small>
              {adds ? <strong>{whole > 0 ? percent(o.votes!, whole) : "0%"}</strong> : null}
            </li>
          ))}
        </ul>
        <Dropped count={r.options!.length - options.length} what="option" />
      </>
    );
  },
);

export const people = { Case, Uptime, Recipe, Nutrition, Menu, Vitals, Doses, Listing, Loan, Quiz, Course, Pipeline, Person, Pass, Match, Rota, Poll };
