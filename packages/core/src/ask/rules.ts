import type { Ask } from "./ask.js";
import type { Fact, Sheet, Sheets } from "./sheet.js";
import { sayTerms } from "./terms.js";

/** Told to a model once. It names what is wanted and never a figure from the data: those are worked out from it. */
export const ASK_RULES = `Turn the question into one JSON object that says what to work out. Do not work anything out yourself, and never write a figure from the data. Answer with the JSON alone.

{ "over": path of the list, exactly as given,
  "want": "value" one figure | "rank" a figure for each thing | "change" two ends compared | "share" parts of a total | "trend" a figure for each date | "rows" the rows themselves,
  "of": the field with the figure, or one worked out from two: {"minus":[a,b]}, {"plus":[a,b]}, {"times":[a,b]}, {"over":[a,b]}. a and b are fields, or another of these. Two time fields can be subtracted: a length of time, in seconds. "today" stands there for the day it is, as in how old something is or how long it has been open: {"minus":["today","opened_on"]}. {"met":[conditions, as in "where"]} is the percentage of the rows that meet them, as in "what percentage of orders came late": "where" then says of which rows, and "by" gives a percentage for each. Leave out to count rows,
  "called": a short name for the figure in the words of the question, such as "downtime", "net sales", "open tickets". No numbers, no dates, no names of things,
  "how": "sum" | "avg" | "median" | "min" | "max" | "count" rows | "distinct" different values of "of",
  "by": field: one figure for each of its values. Needed for rank, share and trend,
  "grain": "day" | "week" | "month" | "quarter" | "year", only to put dates together, or "weekday" to put all Mondays together,
  "split": for trend only: a second field, for a line for each of its values, as in "web and app over time" or "monthly sales by market",
  "where": [ { "field": f, and one of "is": [values], "not": [values], "above": n, "below": n, "atLeast": n, "atMost": n, "during": {"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}, "outside": the same, "than": {"field": g, "is": "more"|"less"|"same"} } ]. "field" may be worked out as "of" may. A missing value is null: {"is":[null]}. A row that does not hold the field makes the answer unknown: when the question leaves such rows out, say {"not":[null]},
  "having": [ { "on": "value" | "change" | "percent" | "count" | "before", and "above", "below", "atLeast" or "atMost": n } ]: a condition on the figures after they are put together,
  "from", "to": for change: both are needed. {"key": field} when the two ends are two fields, else each a stretch of time {"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}, with "on": the date field when there is more than one,
  "rankBy": "percent" to order a change by how much of itself it moved,
  "order": "desc" | "asc", "top": n, when the question asks for an order or for the first few. "Which is the highest" is top 1,
  "tally": true to answer with how many things "by" lists, as in "how many teams spent over 500". "tally": "average" to answer with what one of them has on average, as in "average spend per team": with "want": "value", "how": "sum" and "by": the team. That is not the average of the rows, which has no "by",
  "among": another of these objects: only the things it finds, as in "of last quarter's five biggest, how much this quarter" }

Figures in conditions are in the field's own unit: over $100 is 100 on a field in USD, and 10000 only on one that is said to be in cents.
A list may leave a total row out already. Do not leave it out again.
Work out what was asked and nothing near it: minutes of downtime are no answer to a question about percent of uptime.
If the data cannot answer the question, as with a cause, a forecast or a field that is not there: {"stop":"missing","what":what is not there}. Sums that make no sense, such as a balance added over months or two currencies added together, are missing too.
If two readings that are both reasonable would give different figures, or a word such as "best" says no figure: {"stop":"ambiguous","about":the words,"readings":[the readings, in plain words]}. Do not choose for the person. When only one reading is reasonable, take it.`;

const MOST = 14;
function sayColumn(sheet: Sheet, key: string): string {
  const c = sheet.columns.find((x) => x.key === key)!;
  const held = [...new Set(sheet.rows.map((r) => r[key]))];
  const what = c.role === "measure" ? `figure${c.unit ? `, ${c.unit.endsWith("/100") ? `hundredths${c.unit === "/100" ? "" : ` of ${c.unit.slice(0, -4)}`}` : c.unit}` : ""}${c.once ? `, one for each ${JSON.stringify(c.once)} and counted once for it, so never by or narrowed by what differs within one` : c.adds === "rate" ? ", never added up" : c.adds === "level" ? ", never added up over time" : ""}` : c.role === "time" ? "date" : c.role;
  const some = held.slice(0, c.role === "measure" ? 3 : c.role === "text" || c.role === "id" ? 4 : MOST);
  return `- ${JSON.stringify(key)}: ${what}. ${c.role === "measure" || c.more || held.length > some.length ? "Such as " : ""}${some.map((v) => JSON.stringify(v)).join(", ")}${sheet.rows.some((r) => r[key] === null || r[key] === undefined) && !some.includes(null) ? ", and some are null" : ""}${c.about ? `. ${c.about}` : ""}`;
}
const sayFact = (f: Fact) => `- ${f.column.label}: ${JSON.stringify(f.value)}`;

/** An answer given before, for a question that leans on it. */
export interface Earlier {
  readonly question: string;
  readonly ask: Ask;
  /** The things it listed, without their figures. */
  readonly names?: readonly unknown[];
}
export const FOLLOW_RULES = `What was asked before is below, the oldest first, each with the object that answered it. When the new question leans on the answer before it, write only what is different, with "keep": true. All you do not write stays as it was:
- "make that ten": {"keep":true,"top":10}
- "exclude marketing": {"keep":true,"where":[{"field":"team","not":["Marketing"]}]}. A condition takes the place of the one on the same field.
- "bring it back": {"keep":true,"drop":["team"]}. Other conditions stay. "drop" names fields to stop narrowing by, or parts of the object such as "top", "by" or "having".
- "just those over 500": {"keep":true,"having":[{"on":"value","above":500}]}. The figures on the page are meant, and "want" stays as it was.
- "how many is that?": {"keep":true,"tally":true}
- "what do those add up to?": {"keep":true,"drop":["by","having","top"],"where":[{"field":"team","is":[those that were listed]}]}
- "and the month before?": {"keep":true,"where":[{"field":the date,"during":{"from":...,"to":...}}]}, or another "of" when each month is a field of its own. It is the same figure for another month, and no comparison.
- "by region instead": {"keep":true,"by":"region"}
- "compare with the month before": {"keep":true,"want":"change","from":...,"to":...}
Drop also what the new question no longer means: "how many in total" drops what narrowed it. When the question has a new subject, or goes back to an answer before the last, write a whole object without "keep". Words that tell you what to do with an answer ("exclude", "only", "combined", "the other way round") are about the answer before, and not ambiguous. "Those same five" are the things listed then: name them in a condition.`;
const sayEarlier = (e: Earlier, i: number) => `${i + 1}. ${e.question}\n${JSON.stringify(e.ask)}${e.names?.length ? `\nIt listed, in order: ${e.names.slice(0, 12).map((n) => JSON.stringify(n)).join(", ")}${e.names.length > 12 ? ` and ${e.names.length - 12} more` : ""}` : ""}`;

/** The data as a model needs to see it to write an ask: fields, and some of what they hold. */
export const describeSheets = ({ sheets, facts }: Pick<Sheets, "sheets" | "facts">): string =>
  [
    ...sheets.map((s) => `List ${JSON.stringify(s.path)} (${s.label}), ${s.held ?? s.rows.length} rows${s.partial ? ", and there are more that did not come" : ""}:\n${s.columns.map((c) => sayColumn(s, c.key)).join("\n")}${s.terms?.length ? `\n\n${sayTerms(s.terms)}` : ""}`),
    ...(facts.length ? [`True of all of it, and not fields to ask by:\n${facts.slice(0, 20).map(sayFact).join("\n")}`] : []),
  ].join("\n\n");
export function askPrompt(question: string, sheets: Sheets, { today, earlier = [] }: { readonly today?: string | undefined; readonly earlier?: readonly Earlier[] } = {}): string {
  return [
    describeSheets(sheets),
    ...(today ? [`Today is ${today}.`] : []),
    ...(earlier.length ? [`${FOLLOW_RULES}\n\n${earlier.map(sayEarlier).join("\n")}`] : []),
    `Question: ${question}`,
  ].join("\n\n");
}
