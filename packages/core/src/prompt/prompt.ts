/**
 * What to tell a model, and how to read what it says. `promptFor` writes the rules from a catalog, so they
 * cannot drift from what the engine accepts. `questionFor` describes the data without a value in it.
 * `readPlan` turns the reply into a surface, and `checkPlan` says what is wrong in words a model can act on.
 *
 * `answerWith` does all of it with a model call you give it, and has the answer read once more.
 *
 * Nothing here draws or calls anything by itself, and no model's reply is trusted: the engine still decides.
 */
import { checkSchema, containsBinding, createRegistry, DEFAULT_LIMITS, isBinding, resolvePointer, resolveProps, validateSurface, type ComponentDefinition, type ComponentNode, type DataAnnotations, type Policy, type Surface } from "../index.js";
import { fits } from "./fits.js";
import { formatDate, isCurrency } from "../catalog/format.js";
import { describeSchema, type SchemaInfo } from "../catalog/schema.js";
import { beyond, coverage, heldIn, unknownWords, type Words } from "./coverage.js";

export { answerWith, faultsIn, objectionFor, READER, type Answered, type AnswerOptions, type AnswerStep, type Say } from "./answer.js";

/** The components a model may use, from either renderer: only what each one accepts is read here, never how it is drawn. */
export type Described = { readonly [type: string]: { readonly definition: ComponentDefinition } };

/** What each built-in component is for. Kept here and not in the catalog, so a page that only draws does not load it. */
const USES: { readonly [type: string]: string } = {
  Calculation:
    "A figure worked out in the open. how: add, subtract, multiply, divide (first by the rest), min, max. terms: 2-8 { label, value, unit? }; value is a binding or { state } (a control's or another Calculation's). A switch is 1 or 0. stateKey: where the result goes. unit: the result's.",
  Markdown: "A paragraph or list in Markdown.",
  Heading: "A heading over a group of parts.",
  Text: "One plain line.",
  Callout: "One thing the reader must not miss. At most one in an answer.",
  Citation: "Where a claim comes from.",
  CodeBlock: "Code to read or copy.",
  Stack: "Children one under the other.",
  Row: "Small children side by side, such as buttons.",
  Grid: "Children in equal columns. For two to four Kpis. lead true: the first child is the answer and takes most of the width, the second is facts about it, beside it.",
  Card: "One story on one card: a figure, its chart and its control together.",
  Section: "A titled group without a border.",
  Tabs: "One child shown at a time. labels: one for each child, in order.",
  Accordion: "Detail that stays closed until asked for.",
  Divider: "A line between groups.",
  Kpi: "One figure. delta: how much it changed. goodWhen down: less is better.",
  Table: "Rows to look things up in, or to compare on several things. align end for numbers. groupBy: a field that rows next to each other share, such as a day, said once over them.",
  KeyValue: "The fields of one record, as a list.",
  Progress: "How far along something is. Leave max out when value is a percentage.",
  LineChart: "Change over time. x: the field with the date. y: the fields to draw, all in one unit.",
  BarChart: "A few named things compared. x: the field with the name. y: the fields to draw, all in one unit.",
  DonutChart: "Shares of a whole, for two to six parts. label: the field with the name. value: the field with the figure.",
  Sparkline: "A small line without axes. y: the field to draw.",
  Select: "A choice from a list. options: texts, or {value, label}.",
  Slider: "A number the reader picks.",
  TextField: "Something the reader types.",
  Checkbox: "A yes or no inside a form.",
  Button: "Does one thing when pressed.",
  Form: "Inputs sent together.",
  Segmented: "A choice of two to four, all in view. options: texts, or {value, label}.",
  Switch: "Something on or off.",
  Stepper: "A small whole number, up or down by one.",
  Choices: "One row of the data chosen from a few. valueKey: the field that identifies it. amountKey: the field with its price.",
  Ranking: "Named things in order, largest first. label: the field with the name. value: the field with the figure. change: the field with the change.",
  Gauge: "One figure against its maximum, as an arc. Leave max out when value is a percentage.",
  Steps: "Where a process stands. statusKey: a field that holds done, active, failed or todo.",
  Image: "A picture, with alt text.",
  Checklist: "Things done and to do. doneKey: a field that is true or false.",
  Timeline: "What happened when. dateKey: the field with the date.",
};

/** Props that hold the name of a field in the rows, not a value. Every `key` in a list of columns is one too. */
const FIELDS: { readonly [type: string]: readonly string[] } = {
  Table: ["rowKey", "groupBy"],
  LineChart: ["x", "y"],
  BarChart: ["x", "y"],
  DonutChart: ["label", "value"],
  Sparkline: ["y"],
  Choices: ["valueKey", "labelKey", "detailKey", "amountKey"],
  Ranking: ["label", "value", "change"],
  Steps: ["labelKey", "statusKey", "detailKey"],
  Checklist: ["labelKey", "doneKey"],
  Timeline: ["labelKey", "dateKey"],
  Total: ["name", "value"],
  Verdict: ["name", "by"],
  Heatmap: ["x", "y", "value"],
  Waterfall: ["name", "value"],
  Funnel: ["name", "value"],
  BeforeAfter: ["name", "before", "after"],
  Spread: ["name", "value"],
  Ranges: ["name", "low", "high"],
  Mix: ["name", "value"],
  Calendar: ["date", "value"],
  Versus: ["name", "left", "right", "unitKey"],
  Matrix: ["name"],
  Shelf: ["name", "note"],
  Scorecard: ["name", "value", "goal", "unitKey"],
  Board: ["name", "lane", "detail"],
  Schedule: ["name", "start", "end", "detail"],
  Roadmap: ["name", "start", "end", "detail"],
  Groups: ["by", "value"],
  Histogram: ["value"],
  Projection: ["x", "actual", "expected", "low", "high"],
  BoxPlot: ["by", "value"],
  Retention: ["cohort", "age", "people"],
  ControlChart: ["x", "value"],
  Pareto: ["name", "value"],
  Sensitivity: ["name", "low", "high"],
  Experiment: ["name", "people", "did"],
  Variance: ["name", "before", "after", "status", "priceBefore", "priceAfter", "volumeBefore", "volumeAfter", "unitKey"],
};
/** Of those, the ones that must hold numbers: a ranking by a ticket's reference would be a list of blanks. */
const NUMBERS: { readonly [type: string]: readonly string[] } = {
  LineChart: ["y"],
  BarChart: ["y"],
  DonutChart: ["value"],
  Sparkline: ["y"],
  Choices: ["amountKey"],
  Ranking: ["value", "change"],
  Total: ["value"],
  Verdict: ["by"],
  Heatmap: ["value"],
  Waterfall: ["value"],
  Funnel: ["value"],
  BeforeAfter: ["before", "after"],
  Spread: ["value"],
  Ranges: ["low", "high"],
  Mix: ["value"],
  Calendar: ["value"],
  Versus: ["left", "right"],
  Scorecard: ["value", "goal"],
  Groups: ["value"],
  Histogram: ["value"],
  Projection: ["actual", "expected", "low", "high"],
  BoxPlot: ["value"],
  Retention: ["age", "people"],
  ControlChart: ["value"],
  Pareto: ["value"],
  Sensitivity: ["low", "high"],
  Experiment: ["people", "did"],
  // The volumes are left out: these are all read in the component's own unit, and a count of things is not in it.
  Variance: ["before", "after", "priceBefore", "priceAfter"],
};
const COLUMNS = ["columns", "fields", "features"];

export interface PromptOptions {
  /** The actions an answer may call, each with what it does. Components that need one are left out when there are none. */
  readonly actions?: { readonly [name: string]: string };
  /** The same policy the engine gets. Its `url` and `cents` are used here. */
  readonly policy?: Policy;
  /** Who is answering and for whom, in your own words. It comes first. */
  readonly about?: string;
}

function typeOf(info: SchemaInfo): string {
  switch (info.kind) {
    case "nullable-number":
      return "number";
    case "literal":
      return info.values.map((v) => JSON.stringify(v)).join(" | ");
    case "array": {
      const item = typeOf(info.item);
      return item.includes(" | ") ? `(${item})[]` : `${item}[]`;
    }
    case "object":
      return `{ ${Object.entries(info.shape).map(([k, v]) => `${k}${v.optional ? "?" : ""}: ${k === "key" ? "FIELD" : typeOf(v)}`).join(", ")} }`;
    default:
      return info.kind;
  }
}

/** A component's props as a model should read them, or undefined when the component cannot be used at all. */
function propsOf(d: ComponentDefinition, options: PromptOptions): string | undefined {
  const info = describeSchema(d.props);
  if (info?.kind !== "object") return "";
  const canAct = Object.keys(options.actions ?? {}).length > 0;
  const boundUrls = d.allowBoundUrl === true && (options.policy?.url?.origins?.length ?? 0) > 0;
  const out: string[] = [];
  for (const [name, v] of Object.entries(info.shape)) {
    const acts = d.actionProps?.includes(name) ?? false;
    if (acts && !canAct) {
      if (!v.optional) return undefined;
      continue;
    }
    if (name === "pressLabel" && !canAct) continue;
    const bindable = d.bindable === "*" || (d.bindable?.includes(name) ?? false);
    const list = v.kind === "array";
    const type = acts
      ? "ACTION"
      : d.requiresBinding?.includes(name)
        ? "DATA"
        : d.requiresBindings?.includes(name)
          ? "{ name: DATA }"
          : d.urlProps?.includes(name)
            ? boundUrls ? "URL | DATA" : "URL"
            : FIELDS[d.type]?.includes(name)
              ? list ? "FIELD[]" : "FIELD"
              : `${typeOf(v)}${bindable ? " | DATA" : ""}`;
    // Without its first figure a component has nothing to show, though the schema lets it say so.
    out.push(`${name}${v.optional && d.requiresBinding?.[0] !== name ? "?" : ""}: ${type}`);
  }
  return `{ ${out.join(", ")} }`.replace("{  }", "{}");
}

function line(d: ComponentDefinition, options: PromptOptions): string | undefined {
  const props = propsOf(d, options);
  if (props === undefined) return undefined;
  const use = d.description ?? USES[d.type];
  const inside = d.children === "any" ? " Takes children." : Array.isArray(d.children) ? ` Takes children: ${d.children.join(", ")}.` : "";
  return `- ${d.type} ${props}${use || inside ? `\n  ${`${use ?? ""}${inside}`.trim()}` : ""}`;
}

interface Tree {
  readonly type: string;
  readonly props?: { readonly [key: string]: unknown };
  readonly children?: readonly Tree[];
}
/** Worked examples, over data no one has. One is used only when the catalog holds everything in it. */
const EXAMPLES: readonly { readonly asks: string; readonly data: string; readonly reply: { readonly text: string; readonly show?: Tree } }[] = [
  {
    asks: "How are sign-ups going?",
    data: `"/signups": 2 to 12 rows of { week: date, count: number, plan: text }`,
    reply: {
      text: "Sign-ups by week, with the total above.",
      show: {
        type: "Stack",
        children: [
          { type: "Kpi", props: { label: "Sign-ups", value: { path: "/signups", pipe: [{ sum: "count" }] } } },
          { type: "LineChart", props: { title: "Sign-ups by week", data: { path: "/signups" }, x: "week", y: ["count"] } },
        ],
      },
    },
  },
  {
    asks: "Let me look at one plan at a time.",
    data: `"/signups": 2 to 12 rows of { week: date, count: number, plan: text }\n"/plans": a list of text`,
    reply: {
      text: "Pick a plan and the table follows.",
      show: {
        type: "Card",
        props: { title: "Sign-ups by plan" },
        children: [
          { type: "Select", props: { label: "Plan", stateKey: "plan", options: { path: "/plans" } } },
          { type: "Table", props: { caption: "Sign-ups", rows: { path: "/signups", pipe: [{ filter: { field: "plan", eq: { state: "plan" } } }] }, columns: [{ key: "week", label: "Week" }, { key: "count", label: "Sign-ups", align: "end" }] } },
        ],
      },
    },
  },
];
const typesIn = (tree: Tree | undefined): string[] => (tree ? [tree.type, ...(tree.children ?? []).flatMap(typesIn)] : []);

/**
 * The part of a prompt that stays the same from one question to the next: how to answer, and with what. Send it
 * as the system prompt. The same catalog always gives the same text, so a provider can cache it.
 */
export function promptFor(catalog: Described, options: PromptOptions = {}): string {
  const usable = Object.values(catalog).flatMap(({ definition }) => {
    const text = line(definition, options);
    return text === undefined ? [] : [{ definition, text }];
  });
  const has = (type: string) => usable.some((u) => u.definition.type === type);
  const holds = (name: string) => usable.some(({ text }) => text.includes(name));
  const actions = Object.entries(options.actions ?? {});
  const control = ["Select", "Segmented", "Slider", "Stepper", "Switch"].find(has);
  const examples = EXAMPLES.filter((e) => typesIn(e.reply.show).every(has));
  const origins = options.policy?.url?.origins ?? [];

  const parts = [
    options.about?.trim(),
    `Answer with one JSON object and nothing around it:
{ "text": "...", "show": { "type": "...", "props": { ... }, "children": [ ... ] } }

"text" is one or two sentences in Markdown, as you would say them to a colleague: what the answer covers and what to look at in it, not that something "is shown below". "show" is the interface under it: one component, with others in its children when it takes children. Leave "show" out when words are enough. The reader sees the result and not how it was made, so never name a component, a path or a field to them.`,
    `# Figures
The app holds the data and fills in every figure. You are told what things are called, not what they say.
- Never write a figure, or a claim that rests on one, in "text", a title or a label. Say what is shown: not "Revenue rose 4%" but "Revenue by month".
- When a pipe or a component can work the answer out, let it. Do not tell the reader it was not given, or to work it out or check it themselves.
- DATA is never a value. It is a pointer: { "path": "/orders" }. Use the paths you are given, exactly.
- To work something out from a list of rows, add a pipe. Its steps run in order:
  { "path": "/orders", "pipe": [{ "filter": { "field": "status", "eq": "open" } }, { "sum": "amount" }] }
  The steps: { "filter": { "field": F, "eq" | "ne" | "gte" | "lte": value } }, { "filter": { "field": F, "in": [values] } }, { "sort": { "field": F, "dir": "asc" | "desc" } }, { "limit": n }, { "select": [F] }, and to end with one figure { "sum": F }, { "avg": F }, { "min": F }, { "max": F } or { "count": true }.
- Dates are text, and are compared as it. Write yours the way the data says its own are written, "2026-05" where that is YYYY-MM: { "filter": { "field": "day", "gte": "2026-05-01", "lte": "2026-05-31" } }.
- A figure must cover what you say it covers. Asked about May, filter to May. Dates say how long they span: a list over a week or less cannot give a month's average, nor compare two months. If no list covers it, say which rows are counted. When a figure leaves something out, its label says so: "2026 so far", "Recorded sales", "Top 3", "Owed in USD".${has("Derived") ? "\n- To take one figure from another, or divide by it, use Derived." : ""}${has("Groups") ? "\n- To total, average or count for each of several names or months, use Groups." : ""}
- FIELD is the name of a field in those rows, such as "amount". It is not a path.
- unit is written out, never a pointer: a currency code such as "USD", or a word or sign such as "%" or "ms". Give it only when the data or the question says which.
- An amount whose name says it is in cents, such as "total_cents",${options.policy?.cents?.length ? ` and ${options.policy.cents.map((f) => JSON.stringify(f)).join(", ")},` : ""} has unit "USD/100", with its own currency: it is drawn as dollars. When each row has a currency of its own, "/100". No other field may have it. A share kept as a number from 0 to 1 has unit "ratio": it is drawn as a percentage.
- You are not told which words a field can hold. Filter on one only when the question's data or notes give it, and never on a guess, as a word the data does not use comes out as "none": ${has("Groups") ? "group by the field, or list the rows with it" : "list the rows with that field"}.
- An average of rates counts every row alike, a small one as much as a large one. Its label says "unweighted".${has("Derived") ? " With both counts in the data, divide one total by the other instead." : ""}`,
    `# What to show
- Answer the question first, with the one component that fits it best. Most answers need one to three.
- Choose a card made for the thing asked about before a general one, and a chart before a table.
${has("Statement") ? "- Asked for a sentence or a summary with numbers in it, use Statement.\n" : ""}- Things compared on several measures are one table, not a chart of one of them.
- Do not show the same data twice, nor two units in one chart: visits and revenue are two charts.
- When the question needs a judgement, such as best or on track, say what you went by. Name a thing by what was measured: "Lowest cost", not "Best".
- If the data holds only part of the answer, or the rows behind it, show those and say what is missing. Only when nothing in it helps, say so and leave "show" out.`,
    control && holds("stateKey")
      ? `# Controls
A control keeps what the reader picks under its stateKey, a name you choose. Use it in a filter as { "state": "name" }: { "filter": { "field": "region", "eq": { "state": "region" } } }. Until something is picked, the filter lets every row through.${has("Calculation") ? "\nTo work a figure out from the reader's picks and the data, use Calculation: its terms read { \"state\": \"name\" } or a path, and its stateKey holds the result for other calculations and filters. Never write the result yourself." : ""}${holds("selectKey") ? "\nselectKey shares one choice between a table (with rowKey), a ranking and charts: pressing a row's name, a bar, a slice or a line chooses it, and every part with the same selectKey marks the same id, the row's rowKey, a chart's x or label, or a line's y field. A filter can read it as { \"state\": \"name\" }. defaultSelected: the id chosen at first." : ""}`
      : undefined,
    actions.length > 0
      ? `# Actions
ACTION is { "action": "name", "payload": { ... } }. Only these exist:
${actions.map(([name, does]) => `- ${name}: ${does}`).join("\n")}`
      : undefined,
    holds(": URL") ? `# Links\nURL is an address you were given. Never make one up.${origins.length > 0 ? ` It must begin with ${origins.join(" or ")}.` : ""}` : undefined,
    `# Components
A name with ? may be left out. Nothing else exists: no other types, no other props.${usable.some((u) => fits.has(u.definition)) ? `
Where a card lists what its data holds, it finds those by name: give it data alone. Only for one your record calls something else, add fields: { "the card's name": "your name" }. They are names in the record itself, not in a list inside it. A currency in the record is found too.` : ""}
${usable.map((u) => u.text).join("\n")}`,
    examples.length > 0
      ? `# Examples
${examples.map((e) => `Question: ${e.asks}\nData:\n${e.data}\nAnswer: ${JSON.stringify(e.reply)}`).join("\n\n")}`
      : undefined,
  ];
  return `${parts.filter(Boolean).join("\n\n")}\n`;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const SAMPLE = 50;
const MAX_FIELDS = 40;
const MAX_LINES = 120;
const MAX_DEPTH = 6;
/** A name as it can stand in a line of its own: quoted if it has anything but word characters in it. */
const nameOf = (key: string) => (/^[\w-]+$/.test(key) ? key : JSON.stringify(key));
/** `1`, then words: an exact count is a figure, and the model would repeat it. */
const many = (n: number) => (n === 0 ? "no rows yet" : n === 1 ? "1 row" : n <= 12 ? "2 to 12 rows" : n <= 100 ? "13 to 100 rows" : "more than 100 rows");

function keysOf(records: readonly Record<string, unknown>[]): { shown: string[]; more: string } {
  const keys = [...new Set(records.flatMap((r) => Object.keys(r)))];
  const shown = keys.filter((k) => k !== "" && k.length <= 64).slice(0, MAX_FIELDS);
  return { shown, more: keys.length > shown.length ? ", and others" : "" };
}

const SPANS: readonly [days: number, words: string][] = [[1, "one day"], [7, "a week or less"], [31, "a month or less"], [366, "a year or less"], [Infinity, "more than a year"]];
/** How long dates run for, in words too coarse to be a date: a model has to know that a list cannot answer for a month. */
function spanOf(values: readonly unknown[]): string {
  const times = values.map((v) => Date.parse(v as string)).filter((t) => !Number.isNaN(t));
  if (times.length < 2) return "";
  const days = (Math.max(...times) - Math.min(...times)) / 86_400_000;
  return ` over ${SPANS.find(([most]) => days < most)![1]}`;
}

/** The kind of thing a set of values is. The values are looked at and never repeated. */
function kindOf(values: readonly unknown[], depth: number): string {
  const there = values.filter((v) => v !== null && v !== undefined);
  if (there.length === 0) return "empty";
  const all = (test: (v: unknown) => boolean) => there.every(test);
  if (all((v) => typeof v === "number")) return all((v) => (v as number) >= 0 && (v as number) <= 1) && there.some((v) => !Number.isInteger(v)) ? "number from 0 to 1" : "number";
  if (all((v) => typeof v === "boolean")) return "true or false";
  if (all((v) => typeof v === "string")) return all((v) => formatDate(v) !== undefined) ? `date${WRITTEN[(there[0] as string).length] && there.every((v) => (v as string).length === (there[0] as string).length && DATE.test(v as string)) ? ` written ${WRITTEN[(there[0] as string).length]}` : ""}${spanOf(there)}` : all((v) => /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v as string)) ? `date and time${spanOf(there)}` : all((v) => /^\d\d:\d\d(:\d\d)?$/.test(v as string)) ? "time" : "text";
  if (depth >= MAX_DEPTH) return "more inside";
  if (all(Array.isArray)) {
    const items = (there as unknown[][]).flatMap((v) => v.slice(0, SAMPLE)).slice(0, SAMPLE);
    if (items.length === 0) return "an empty list";
    return `a list of ${items.every(isRecord) ? fieldsOf(items, depth + 1) : kindOf(items, depth + 1)}`;
  }
  return all(isRecord) ? fieldsOf(there as Record<string, unknown>[], depth + 1) : "mixed";
}
function fieldsOf(records: readonly Record<string, unknown>[], depth: number): string {
  const { shown, more } = keysOf(records);
  return `{ ${shown.map((k) => `${nameOf(k)}${records.some((r) => r[k] === undefined || r[k] === null) ? "?" : ""}: ${kindOf(records.map((r) => r[k]), depth)}`).join(", ")}${more} }`;
}

/**
 * The data as paths and kinds, one to a line, with no value from it: a model that never sees a figure cannot
 * misquote it. The names of fields are shown, so data kept under people's names or addresses should be a list.
 */
export function shapeOf(data: unknown): string {
  const lines: string[] = [];
  const walk = (v: unknown, path: string, depth: number) => {
    if (lines.length >= MAX_LINES) return;
    const at = JSON.stringify(path);
    if (Array.isArray(v)) {
      const rows = v.slice(0, SAMPLE);
      lines.push(`${at}: ${rows.length === 0 ? "a list, empty for now" : rows.every(isRecord) ? `${many(v.length)} of ${fieldsOf(rows, 1)}` : `a list of ${kindOf(rows, 1)}`}`);
      return;
    }
    if (!isRecord(v) || depth >= MAX_DEPTH) {
      lines.push(`${at}: ${kindOf([v], 0)}`);
      return;
    }
    // A record gets a line of its own, since a card takes the whole of it, and then one for each thing inside.
    if (path !== "") lines.push(`${at}: a record`);
    const { shown, more } = keysOf([v]);
    for (const k of shown) walk(v[k], `${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`, depth + 1);
    if (more) lines.push(`${at}: has others too`);
  };
  walk(data, "", 0);
  return lines.length > 0 ? lines.join("\n") : "There is no data.";
}

const MAX_WORDS = 20;
const MAX_WORD = 40;

export interface QuestionOptions {
  readonly question: string;
  /** What the answer may draw on: the same data the message starts with. Only its shape is sent. */
  readonly data?: unknown;
  /** From `suggest`. Cards known to fit this data, for the model to copy. */
  readonly suggestions?: readonly { readonly shows: string; readonly node: { readonly type: string; readonly props: { readonly [key: string]: unknown } } }[];
  /** The reader's date, "2026-06-03". Without it "last month" means nothing to a model. */
  readonly today?: string;
  /**
   * Fields whose words the model may be told, such as "/orders/status" for the status of each row of "/orders".
   * These words do leave your app: name only fields that hold a few fixed ones, and nothing about a person.
   *
   * Give the words yourself, `{ "/orders/status": ["open", "late", "refunded"] }`, for those no row holds today.
   * Pass the same to `checkPlan`, and "none" is accepted for them.
   */
  readonly words?: Words;
  /** Anything else it should know, such as what a field means. */
  readonly notes?: string;
}

/** The part of a prompt that changes: the question, and what there is to answer it with. */
export function questionFor({ question, data, suggestions = [], today, words = [], notes }: QuestionOptions): string {
  const line = (path: string, held: readonly string[]) => `${nameOf(path.slice(path.lastIndexOf("/") + 1).replace(/~1/g, "/").replace(/~0/g, "~"))} in ${JSON.stringify(path.slice(0, path.lastIndexOf("/")))}: ${[...held].sort().map((v) => JSON.stringify(v)).join(", ")}`;
  const told = !Array.isArray(words) ? Object.entries(words).map(([path, held]) => line(path, held as readonly string[])) : (words as readonly string[]).flatMap((path) => {
    const cut = path.lastIndexOf("/");
    const found = resolvePointer(data, path.slice(0, cut));
    const rows = found.state === "present" ? found.value : undefined;
    const field = path.slice(cut + 1).replace(/~1/g, "/").replace(/~0/g, "~");
    const held = [...new Set((Array.isArray(rows) ? rows.filter(isRecord) : []).map((r) => r[field]))].filter((v): v is string => typeof v === "string" && v !== "" && v.length <= MAX_WORD);
    // A field with more than a few is names or sentences, whatever it was called.
    return held.length === 0 || held.length > MAX_WORDS ? [] : [line(path, held)];
  });
  return [
    `Data:\n${data === undefined ? "There is no data." : shapeOf(data)}`,
    told.length > 0 ? `The words these fields hold:\n${told.join("\n")}` : undefined,
    today ? `Today is ${today}.` : undefined,
    notes?.trim() ? `Notes:\n${notes.trim()}` : undefined,
    suggestions.length > 0 ? `These already fit this data. Copy one, or several, if they answer the question:\n${suggestions.map((s) => `- ${s.shows}: ${JSON.stringify(s.node)}`).join("\n")}` : undefined,
    `Question: ${question}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export type Plan = { readonly ok: true; readonly text: string | undefined; readonly surface: Surface | undefined } | { readonly ok: false; readonly problem: string };

/** The first whole JSON object in a reply. Models put fences and a sentence around it, whatever they are told. */
function firstObject(reply: string): unknown {
  for (let start = reply.indexOf("{"), tries = 0; start >= 0 && tries < 20; start = reply.indexOf("{", start + 1), tries++) {
    let depth = 0;
    let quoted = false;
    for (let i = start; i < reply.length; i++) {
      const c = reply[i];
      if (quoted) {
        if (c === "\\") i++;
        else if (c === '"') quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try {
          return JSON.parse(reply.slice(start, i + 1));
        } catch {
          break;
        }
      }
    }
  }
  return undefined;
}

/**
 * A reply as text and a surface. The surface is only put in the engine's form, never mended: nothing is guessed,
 * left out or filled in. Each part is named by its place, "show.0.1" for the second child of the first.
 */
export function readPlan(reply: string, surfaceId = "main"): Plan {
  const plan = firstObject(reply);
  if (!isRecord(plan)) return { ok: false, problem: "The reply is not one JSON object." };
  const { text, show } = plan;
  if (text !== undefined && typeof text !== "string") return { ok: false, problem: `"text" is not a string.` };
  if (show === undefined || show === null) return text ? { ok: true, text, surface: undefined } : { ok: false, problem: `No whole JSON object in the reply has "text" or "show". Check that every { and [ is closed.` };
  const nodes: Record<string, ComponentNode> = {};
  const open: [string, unknown][] = [["show", show]];
  let count = 0;
  while (open.length > 0) {
    const [id, part] = open.pop()!;
    if (!isRecord(part) || typeof part["type"] !== "string") return { ok: false, problem: `${id} is not a component: it needs a "type".` };
    if (++count > DEFAULT_LIMITS.maxNodes || id.length > DEFAULT_LIMITS.maxIdLength) return { ok: false, problem: "The answer has too many parts, or they go too deep." };
    const { type, props = {}, children } = part;
    if (!isRecord(props)) return { ok: false, problem: `"props" of ${id} is not an object.` };
    if (children !== undefined && !Array.isArray(children)) return { ok: false, problem: `"children" of ${id} is not a list.` };
    const ids = (children ?? []).map((_, i) => `${id}.${i}`);
    nodes[id] = { id, type, props, ...(ids.length > 0 ? { children: ids } : {}) };
    ids.forEach((child, i) => open.push([child, (children as unknown[])[i]]));
  }
  return { ok: true, text, surface: { id: surfaceId, revision: 0, rootId: "show", nodes } };
}

export interface CheckOptions {
  readonly data?: unknown;
  readonly annotations?: DataAnnotations;
  readonly policy?: Policy;
  /** The words a field can hold, as given to `questionFor`. Filtered by one of them, "none" is an answer and not a guess. */
  readonly words?: Words;
}

/**
 * What is wrong with a surface, one line for each thing, to send back to the model for another try. An empty list
 * is a surface the engine will draw. It also finds what the engine shows as empty and does not refuse: a path
 * that leads nowhere, a field the rows do not have, a unit they are not in, and a figure that leaves something
 * out and does not say so (`coverage.ts`). No line holds a value from the
 * data, but for two: a word the plan itself filters by, as the data spells it, and the currency of rows given another.
 */
export function checkPlan(surface: Surface, catalog: Described, { data, annotations, policy, words }: CheckOptions = {}): string[] {
  const registry = createRegistry(Object.values(catalog).map((e) => e.definition));
  // The registry holds copies, and what a card needs is kept by the definition itself.
  const own = new Map(Object.values(catalog).map((e) => [e.definition.type, e.definition]));
  const at = (id: string | undefined) => (id === undefined ? "" : `${id}${surface.nodes[id] ? ` (${surface.nodes[id].type})` : ""}: `);
  const { diagnostics } = validateSurface(surface, { limits: DEFAULT_LIMITS, registry, policy, allowStaged: false });
  const refused = diagnostics.filter((d) => d.severity === "error").map((d) => `${at(d.nodeId)}${d.message}`);
  if (refused.length > 0) return refused;

  const out: string[] = [];
  const uncovered = coverage({ surface, data, annotations, has: (type) => own.has(type) });
  for (const [id, node] of Object.entries(surface.nodes)) {
    const { props, bindings } = resolveProps(node.props, data, annotations);
    const wrong = bindings.flatMap((b) => {
      const [prop, path] = [`${at(id)}${b.propPointer.slice(1)}: `, JSON.stringify(b.dataPointer)];
      // What the reader has yet to pick is not missing.
      if (b.dataPointer.startsWith("state:")) return [];
      return b.state === "missing" ? [`${prop}there is no ${path} in the data`] : b.state === "invalid" ? [`${prop}${path} is not a list, so a pipe does not fit it${own.has("Derived") ? ". To take one figure from another, use Derived" : ""}`] : [];
    });
    wrong.push(...pipedFields(node.props, data, annotations, words).map((p) => `${at(id)}${p}`));
    out.push(...wrong);
    if (wrong.length > 0 || bindings.some((b) => b.state !== "present")) continue;
    const { props: schema } = registry.get(node.type)!;
    if (schema && Object.values(node.props).some(containsBinding)) {
      const result = checkSchema(schema, props);
      if (!result.ok) {
        const list = Object.entries(node.props).find(([p, v]) => isBinding(v) && Array.isArray(props[p]) && result.issues.some((i) => i.startsWith(p) && i.includes("number")));
        out.push(`${at(id)}${result.issues.join("; ")}${list ? `. "${list[0]}" is still a list: end its pipe with one figure, such as { "sum": field }` : ""}`);
        continue;
      }
    }
    const unfit = fits.get(own.get(node.type)!)?.(props["data"], node.props["fields"]);
    // The component would refuse to leave one out of the sum, and so would show nothing.
    const many = node.type === "WhatIf" && isRecord(props["factors"]) && Object.keys(props["factors"]).length > 4;
    out.push(...[...(unfit ? [unfit] : []), ...(many ? ["factors: takes 4 at most"] : []), ...unknownFields(node, props), ...apart(node, props), ...repeated(node, props, own.has("Groups")), ...scaled(node, policy?.cents), ...mixed(node, props, data, annotations), ...uncovered(node)].map((f) => `${at(id)}${f}`));
  }
  return out;
}

/** A field that is there, with nothing in it that can be added up or drawn to scale. */
const notNumber = (rows: readonly Record<string, unknown>[], f: string) => {
  const there = rows.map((r) => r[f]).filter((v) => v !== null && v !== undefined);
  return there.length > 0 && !there.some((v) => typeof v === "number") ? [`${JSON.stringify(f)} does not hold numbers`] : [];
};
const lacks = (rows: readonly Record<string, unknown>[], f: string) => (rows.some((r) => Object.hasOwn(r, f)) ? [] : [`the data has no field ${JSON.stringify(f)}. It has ${keysOf(rows.slice(0, SAMPLE)).shown.map(nameOf).join(", ")}`]);

const plain = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** A word to filter by that the data has, spelled another way. It would match nothing, and "none" would be shown as the answer. */
function misspelt(rows: readonly Record<string, unknown>[], filter: { readonly [key: string]: unknown }): string[] {
  const field = filter["field"] as string;
  const words = [filter["eq"], filter["ne"], ...(Array.isArray(filter["in"]) ? (filter["in"] as unknown[]) : [])].filter((v): v is string => typeof v === "string" && plain(v) !== "");
  return words.flatMap((word) => {
    if (rows.some((r) => r[field] === word)) return [];
    const real = rows.map((r) => r[field]).find((v) => typeof v === "string" && plain(v) === plain(word));
    return real === undefined ? [] : [`no ${JSON.stringify(field)} is ${JSON.stringify(word)}. It is spelled ${JSON.stringify(real)}`];
  });
}

const DATE = /^\d{4}(-\d\d(-\d\d)?)?$/;
const WRITTEN: { readonly [length: number]: string } = { 4: "YYYY", 7: "YYYY-MM", 10: "YYYY-MM-DD" };
/** A day compared with months, or a month with days. They are compared as text, so "2026-03" is before "2026-03-01" and March would be left out. */
function otherDates(rows: readonly Record<string, unknown>[], filter: { readonly [key: string]: unknown }): string[] {
  const field = filter["field"] as string;
  const held = rows.map((r) => r[field]).filter((v) => v !== null && v !== undefined);
  const length = typeof held[0] === "string" ? held[0].length : 0;
  if (!held.every((v) => typeof v === "string" && v.length === length && DATE.test(v))) return [];
  // A longer lte takes in the whole month, and a shorter gte begins with it: those two are right as they are.
  const asked = [filter["eq"], filter["ne"], ...(Array.isArray(filter["in"]) ? (filter["in"] as unknown[]) : []), ...[filter["gte"]].filter((v) => String(v).length > length), ...[filter["lte"]].filter((v) => String(v).length < length)];
  return asked.flatMap((v) => (typeof v === "string" && DATE.test(v) && v.length !== length ? [`${JSON.stringify(field)} is written ${WRITTEN[length]}, so ${JSON.stringify(v)} leaves out rows it should take in. Write it the same way`] : []));
}

/** Field names in pipes that the rows do not have: a filter on one would leave nothing, and a sum would be empty. */
function pipedFields(props: unknown, data: unknown, annotations: DataAnnotations | undefined, words: Words | undefined): string[] {
  if (isBinding(props)) {
    const found = resolvePointer(data, props.path, annotations);
    const rows = found.state === "present" && Array.isArray(found.value) ? found.value.filter(isRecord) : [];
    if (rows.length === 0) return [];
    const fields = (props.pipe ?? []).flatMap((op): readonly string[] => ("filter" in op ? [op.filter.field] : "sort" in op ? [op.sort.field] : "select" in op ? op.select : "sum" in op ? [op.sum] : "avg" in op ? [op.avg] : "min" in op ? [op.min] : "max" in op ? [op.max] : []));
    const added = (props.pipe ?? []).flatMap((op) => ("sum" in op ? [op.sum] : "avg" in op ? [op.avg] : "min" in op ? [op.min] : "max" in op ? [op.max] : []));
    const asked = (props.pipe ?? []).flatMap((op) => ("filter" in op ? [op.filter] : []));
    return [...[...new Set(fields)].flatMap((f) => lacks(rows, f)), ...added.flatMap((f) => notNumber(rows, f)), ...asked.flatMap((f) => {
      const near = [...misspelt(rows, f), ...otherDates(rows, f)];
      return near.length > 0 ? near : [...unknownWords(rows, props.path, f, words), ...beyond(rows, f)];
    })].map((m) => `pipe on ${JSON.stringify(props.path)}: ${m}`);
  }
  return typeof props === "object" && props !== null ? Object.values(props).flatMap((v) => pipedFields(v, data, annotations, words)) : [];
}

/** Field names that none of a component's rows have. */
function unknownFields(node: ComponentNode, resolved: { readonly [key: string]: unknown }): string[] {
  const source = ["data", "rows", "items", "parts", "options"].map((k) => resolved[k]).find((v) => typeof v === "object" && v !== null);
  const rows = (Array.isArray(source) ? source : [source]).filter(isRecord);
  const own = FIELDS[node.type];
  if (rows.length === 0 || (!own && !Object.hasOwn(USES, node.type))) return [];
  const named: [string, unknown][] = [
    ...(own ?? []).flatMap((p): [string, unknown][] => (Array.isArray(node.props[p]) ? (node.props[p] as unknown[]).map((f) => [p, f]) : [[p, node.props[p]]])),
    ...COLUMNS.flatMap((p): [string, unknown][] => (Array.isArray(node.props[p]) ? (node.props[p] as unknown[]).map((c) => [p, isRecord(c) ? c["key"] : undefined]) : [])),
  ];
  return named.flatMap(([prop, f]) => (typeof f === "string" ? [...lacks(rows, f), ...(NUMBERS[node.type]?.includes(prop) ? notNumber(rows, f) : [])].map((m) => `${prop}: ${m}`) : []));
}

const CENTS = /(^|[^a-z])cents$|[a-z]Cents$/;
/** What a field of money is called. Asked only of rows in several currencies, where a sum with no unit hides what was added. */
const MONEY = /(^|_)(amount|charge|price|cost|fee|revenue|sale|total|subtotal|value|due|owed|paid|balance|budget|spend|income|profit|tax|discount|salary|rent|bill)s?(_|$)/i;
const snake = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1_$2");
const RATIO = /(^|[^a-z])ratio$|[a-z]Ratio$/;
/** Other props that take one figure in the component's own unit. */
const FIGURES = ["base", "fixed", "price", "cost", "less"];
/** The field a figure comes from: the one its pipe adds up, or else the last name in its path. */
const sourceOf = (v: unknown): string | undefined => {
  if (!isBinding(v)) return undefined;
  const last = v.pipe?.at(-1) as Record<string, unknown> | undefined;
  if (last && "count" in last) return undefined;
  const added = last && (last["sum"] ?? last["avg"] ?? last["min"] ?? last["max"]);
  return typeof added === "string" ? added : v.path.split("/").pop();
};
/**
 * A figure that would be drawn a hundred times too large or too small. Only a field that says itself what it holds
 * is judged: "0.9" may well be nine tenths of a percent.
 */
function scaled({ type, props }: ComponentNode, cents: readonly string[] = []): string[] {
  const units = isRecord(props["units"]) ? props["units"] : {};
  const pairs: [string, unknown, unknown][] = [
    ...["value", "first", "max", ...FIGURES, ...(props["how"] === "per" ? [] : ["second"])].map((p): [string, unknown, unknown] => [p, sourceOf(props[p]), props["unit"]]),
    ...(props["how"] === "count" ? [] : (NUMBERS[type] ?? []).flatMap((p) => [props[p]].flat().map((f): [string, unknown, unknown] => [p, f, props[p === "change" ? "changeUnit" : "unit"]]))),
    ...COLUMNS.flatMap((p) => (Array.isArray(props[p]) ? (props[p] as unknown[]).filter(isRecord).map((c): [string, unknown, unknown] => [p, c["key"], c["unit"]]) : [])),
    ...["values", "factors"].flatMap((p) => (isRecord(props[p]) ? Object.entries(props[p]).map(([k, v]): [string, unknown, unknown] => [`${p}/${k}`, sourceOf(v), units[k]]) : [])),
    ...(isRecord(props["fields"]) ? Object.values(props["fields"]).map((f): [string, unknown, unknown] => ["fields", f, CARD]) : []),
  ];
  return pairs.flatMap(([at, field, unit]) => {
    if (typeof field !== "string") return [];
    const name = JSON.stringify(field);
    if (CENTS.test(field) || cents.includes(field)) {
      if (unit === CARD) return [`${at}: ${name} is in cents and this card reads whole amounts. Use a Table with unit "USD/100"`];
      return typeof unit === "string" && unit.endsWith("/100") ? [] : [`${at}: ${name} is in cents. Give it unit "USD/100" with its own currency, or "/100" when the rows have different ones`];
    }
    return RATIO.test(field) && unit === "%" ? [`${at}: ${name} is a number from 0 to 1. Give it unit "ratio", not "%"`] : [];
  });
}
/**
 * Money in the wrong currency, or in two at once. Dollars and euros add up to nothing, and a euro with a dollar
 * sign is a wrong figure in good type. The cards see to this themselves.
 */
function mixed({ type, props }: ComponentNode, resolved: { readonly [key: string]: unknown }, data: unknown, annotations: DataAnnotations | undefined): string[] {
  const codeOf = (unit: unknown) => (typeof unit === "string" ? unit.replace(/\/100$/, "") : "");
  const isMoney = (field: unknown, unit: unknown) => (typeof field === "string" && (CENTS.test(field) || MONEY.test(snake(field)))) || isCurrency(codeOf(unit));
  const wrong = (at: string, codes: readonly string[], unit: unknown, free: string) => {
    const said = codeOf(unit);
    if (codes.length > 1) return [`${at}: these rows are in more than one currency${free}`];
    return codes.length === 1 && isCurrency(said) && said !== codes[0] ? [`${at}: these rows are in ${codes[0]}, not ${said}`] : [];
  };
  const APART = ", so they cannot be added up or compared. Filter to one currency and name it, with one component for each, or use Groups by the currency to total each";
  const out: string[] = [];
  const figures: [string, unknown, unknown][] = [
    ...["value", "first", "second", ...FIGURES].map((p): [string, unknown, unknown] => [p, props[p], p === "second" && props["how"] === "per" ? undefined : props["unit"]]),
    ...["values", "factors"].flatMap((p) => (isRecord(props[p]) ? Object.entries(props[p]).map(([k, v]): [string, unknown, unknown] => [`${p}/${k}`, v, isRecord(props["units"]) ? props["units"][k] : undefined]) : [])),
  ];
  for (const [at, v, unit] of figures) {
    if (!isBinding(v) || !v.pipe?.length || !isMoney(sourceOf(v), unit)) continue;
    const { rows } = resolveProps({ rows: { path: v.path, pipe: v.pipe.slice(0, -1) } }, data, annotations).props;
    out.push(...wrong(at, heldIn(rows), unit, APART));
  }
  for (const p of COLUMNS) {
    for (const c of Array.isArray(props[p]) ? (props[p] as unknown[]).filter(isRecord) : []) {
      if (isCurrency(codeOf(c["unit"]))) out.push(...wrong(`${p}/${String(c["key"])}`, heldIn(resolved["rows"] ?? resolved["data"]), c["unit"], `. Give no currency${CENTS.test(String(c["key"])) ? `, only "/100"` : ""}, and a column for the currency itself`));
    }
  }
  if (type === "Groups" && /currency/i.test(String(props["by"]))) return out;
  const drawn = props["how"] === "count" ? [] : (NUMBERS[type] ?? []).flatMap((p) => [props[p]].flat());
  if (drawn.some((f) => isMoney(f, props["unit"]))) out.push(...wrong("data", heldIn(resolved["data"]), props["unit"], APART));
  return out;
}
/** Stands for the unit of a field a card reads, which the plan cannot give. */
const CARD = Symbol("card");

/** How many times larger one series may be than another before the smaller is a flat line along the bottom. */
const APART = 50;
/** Series drawn together that cannot be read together. Their sizes are compared, and not told. */
function apart(node: ComponentNode, resolved: { readonly [key: string]: unknown }): string[] {
  const [y, rows] = [node.props["y"], resolved["data"]];
  if (!Array.isArray(y) || !Array.isArray(rows)) return [];
  const tops = y.map((f) => ({ f, top: rows.reduce((n: number, r) => (isRecord(r) && typeof r[String(f)] === "number" ? Math.max(n, Math.abs(r[String(f)] as number)) : n), 0) })).filter((t) => t.top > 0);
  const [least, most] = [tops.reduce((a, b) => (b.top < a.top ? b : a), tops[0]!), tops.reduce((a, b) => (b.top > a.top ? b : a), tops[0]!)];
  return tops.length > 1 && most.top > APART * least.top ? [`y: ${JSON.stringify(least.f)} is too small to see beside ${JSON.stringify(most.f)}. Give each a chart of its own`] : [];
}

/** The prop that names each mark in a chart, where every name should come once. */
const ONCE: { readonly [type: string]: string } = { LineChart: "x", BarChart: "x", DonutChart: "label", Mix: "name", Ranking: "label", Variance: "name" };
/** Rows that were not added up: a category twice in a donut has two shares, and three regions in one line are a zigzag. */
function repeated(node: ComponentNode, resolved: { readonly [key: string]: unknown }, groups: boolean): string[] {
  const prop = ONCE[node.type];
  const [field, rows] = [prop && node.props[prop], resolved["data"]];
  // A filter the reader has yet to pick lets every row through. Picked, it may leave one for each name.
  if (typeof field !== "string" || !Array.isArray(rows) || JSON.stringify(node.props["data"] ?? null).includes('{"state":')) return [];
  const names = rows.filter(isRecord).map((r) => r[field]).filter((v) => v !== null && v !== undefined);
  return new Set(names).size < names.length ? [`${prop}: more than one row has the same ${JSON.stringify(field)}, so it would be drawn more than once. ${groups ? "Add them up with Groups, or filter" : "Filter"} to one row for each`] : [];
}

/** Asks for the answer again, with what was wrong. Send it after the reply it is about. */
export const retryFor = (problems: readonly string[]): string => `That answer cannot be shown:\n${problems.slice(0, 20).map((p) => `- ${p}`).join("\n")}\n\nSend the whole JSON object again with this put right.`;

