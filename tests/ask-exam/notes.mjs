// What an app would declare, from the exam's own notes on its fields, by fixed rules.
export function measuresOf(d) {
  const out = {}; const cur = /"(?:billing_)?currency":\s*"([A-Z]{3})"/i.exec(JSON.stringify(d.data))?.[1];
  for (const [name, note] of Object.entries(d.notes ?? {})) {
    if (typeof note !== "string") continue;
    const m = { about: note }; const n = note.toLowerCase();
    const code = cur ?? (/\b(usd|dollar)/.test(n) ? "USD" : /\b(eur|euro)/.test(n) ? "EUR" : /\bgbp|pound sterling|pence/.test(n) ? "GBP" : undefined);
    if (/\b(cents?|minor units?|pence)\b/.test(n) && !/per cent/.test(n)) m.unit = `${code ?? ""}/100`;
    if (/(balance|snapshot|stock|point.in.time|headcount|level)/.test(n) && /(not|never|don't|do not|only).{0,60}(time|month|date|day|week|quarter|period)/.test(n)) m.adds = "level";
    if (/\b(rate|ratio|percent|percentage|average|score per)\b/.test(n) && /(not|never|cannot).{0,30}(sum|add)/.test(n)) m.adds = "rate";
    for (const k of new Set([name, name.split(/[.[\]*]+/).filter(Boolean).at(-1)])) out[k] = m;
  }
  return out;
}
