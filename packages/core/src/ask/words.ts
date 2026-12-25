/** Words, as a question types them and as a field is named, brought to one form so that they can be compared. */

const IRREGULAR: Readonly<Record<string, string>> = { people: "person", men: "man", women: "woman", children: "child", staff: "person", spent: "spend", sold: "sell", sales: "sale", paid: "pay", bought: "buy", made: "make", costs: "cost", cost: "cost", grew: "grow", grown: "grow", fell: "fall", fallen: "fall", rose: "rise", risen: "rise", went: "go", gone: "go", taken: "take", took: "take", lost: "lose", left: "leave", days: "day", hrs: "hour", hr: "hour", mins: "minute", min: "minute", secs: "second", sec: "second", qty: "quantity", avg: "average", amt: "amount", pct: "percent", percentage: "percent", num: "number", dept: "department", acct: "account", cust: "customer", temp: "temperature", biz: "business", mo: "month", yr: "year", wk: "week", status: "status", analysis: "analysis", bus: "bus", gas: "gas", series: "series", news: "news", less: "less", plus: "plus", minus: "minus", this: "this", was: "be", is: "be", are: "be", were: "be", has: "have", had: "have", does: "do", did: "do", its: "its", us: "us", address: "address", business: "business", access: "access", process: "process", class: "class", loss: "loss", miss: "miss", pass: "pass", us_: "us" };

const SPELT = new Set(["one", "three", "five", "nine", "twelve", "twenty", "there", "these", "those", "where"]);

/** One form for "Regions" and "region", "opened" and "open". Rough on purpose: both sides go through it. */
export function stem(word: string): string {
  const w = word.toLowerCase().replace(/['\u2019]s$/, "").replace(/['\u2019]/g, "");
  if (Object.hasOwn(IRREGULAR, w)) return IRREGULAR[w]!;
  if (w.length < 4 || SPELT.has(w) || /\d/.test(w)) return w;
  if (/ies$/.test(w)) return `${w.slice(0, -3)}y`;
  if (/(sses|shes|ches|xes|zes)$/.test(w)) return w.slice(0, -2);
  if (/[^s]s$/.test(w) && !/(us|is|ss)$/.test(w)) return stem(w.slice(0, -1));
  for (const end of ["ing", "ed"]) {
    if (!w.endsWith(end) || w.length < end.length + 3 || !/[aeiouy]/.test(w.slice(0, -end.length))) continue;
    const root = w.slice(0, -end.length);
    if (/([^aeiouls])\1$/.test(root)) return root.slice(0, -1);
    return root;
  }
  return w.length > 4 && w.endsWith("e") ? w.slice(0, -1) : w;
}

/** The words of a field's name or a value: "thisMonth", "cost_usd", "Head-count". */
export const wordsIn = (name: string): string[] =>
  name
    .normalize("NFKC")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^\p{L}\p{N}'\u2019%]+/u)
    .filter(Boolean);

export const stems = (name: string): string[] => wordsIn(name).map(stem);

/** How many letters apart two words are, up to two: a slip of the finger, not another word. */
export function apart(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const [x, y] = [a.slice(i, a.length - j), b.slice(i, b.length - j)];
  if (x.length <= 1 && y.length <= 1) return x || y ? 1 : 0;
  return x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0] ? 1 : 2;
}
