const near = (a, b) => a === b || (typeof a === "number" && typeof b === "number" && (Math.abs(a - b) <= 0.0051 || Math.abs(a - b) <= Math.abs(b) * 1e-4));
const scales = (unit) => unit?.endsWith("/100") ? [0.01, 1] : unit === "ratio" ? [100, 1] : unit === "s" ? [1 / 60, 1, 1 / 3600] : unit === "ms" ? [1, 1e-3] : [1];
const key = (s) => String(s).trim().toLowerCase();
export function grade(e, f) {
  return scales(f.unit).some((k) => {
    const v = (x) => (x === null || x === undefined ? null : x * k);
    const okItems = () => { const lost = new Set((e.unknown ?? []).map(key)); const got = (f.items ?? []).filter((g) => !(g.value === null && lost.has(key(g.name)))); if (got.length !== e.items.length) return false; return e.items.every((x, i) => { const g = e.ordered ? got[i] : got.find((g) => key(g.name) === key(x.name)); return g && key(g.name) === key(x.name) && (x.value === undefined || (near(v(g.value), x.value) || (g.before !== undefined && near(Math.abs(v(g.value)), x.value)))); }); };
    const okValue = () => e.value === null ? f.value === null || f.value === undefined : near(v(f.value), e.value) || (!e.items && f.items?.length === 1 && near(v(f.items[0].value), e.value)) || (!e.items && f.value === undefined && f.items && near(f.items.length, e.value));
    if (e.items && !okItems()) return false;
    if ("value" in e && !okValue()) return false;
    if (e.unknown?.length) { const u = new Set((f.unknown ?? []).map(key)); if (!e.unknown.every((n) => u.has(key(n)))) return false; }
    return true;
  });
}
