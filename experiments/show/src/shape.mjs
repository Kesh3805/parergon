/** What is done to a result before it is drawn, the same in the front and on the page. Nothing is worked out here, and no value is changed. */
const isRow = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isRows = (v) => Array.isArray(v) && v.length > 0 && v.every(isRow);
const one = (word) => (/ies$/i.test(word) ? word.replace(/ies$/i, "y") : /(ss|us|is)$/i.test(word) ? word : word.replace(/s$/i, ""));
/** From here on, names with a number each are a list, and not some figures side by side. */
const LIST = 9;

/** `{ areas: { AK: 12, CA: 105, … } }` is a list that was written short. As rows it can be put in order, and its names stay as they are. */
export function spread(v, name = "name", depth = 0) {
  if (depth > 6) return v;
  if (Array.isArray(v)) return v;
  if (!isRow(v)) return v;
  const entries = Object.entries(v);
  if (depth > 0 && entries.length >= LIST && entries.every(([, x]) => typeof x === "number")) return entries.map(([k, x]) => ({ [one(name)]: k, count: x }));
  let changed = false;
  const out = Object.fromEntries(entries.map(([k, x]) => { const y = spread(x, k, depth + 1); changed ||= y !== x; return [k, y]; }));
  return changed ? out : v;
}

/** Every list of records in it, by path. */
export function lists(v, path = "", depth = 0) {
  if (isRows(v)) return [[path, v]];
  return isRow(v) && depth < 6 ? Object.entries(v).flatMap(([k, x]) => lists(x, `${path}/${k}`, depth + 1)) : [];
}
export const fieldsOf = (rows) => [...new Set(rows.flatMap(Object.keys))];

const PICTURE = /^https?:\/\/\S+\.(webp|png|jpe?g|gif|svg|avif)(\?\S*)?$/i;
/** Addresses of pictures say nothing to a reader, and a page that may load nothing cannot show them. All of the result is a press away. */
const bare = (rows) => {
  const drop = fieldsOf(rows).filter((k) => { const held = rows.map((r) => r[k]).filter((x) => x !== null && x !== undefined && x !== ""); return held.length > 0 && held.every((x) => typeof x === "string" && PICTURE.test(x)); });
  return drop.length ? rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !drop.includes(k)))) : rows;
};
const only = (rows, fields) => rows.map((r) => Object.fromEntries(fields.filter((f) => Object.hasOwn(r, f)).map((f) => [f, r[f]])));

/** The lists with only the fields that were named, in that order. Without names, all but the pictures' addresses. */
export function pick(data, fields) {
  const all = spread(data);
  const put = (v, depth = 0) => {
    if (isRows(v)) return bare(v);
    if (!isRow(v) || depth > 6) return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x, depth + 1)]));
  };
  if (!fields?.length) return put(all);
  const with_ = lists(all).filter(([, rows]) => fields.some((f) => fieldsOf(rows).includes(f)));
  return Object.fromEntries(with_.map(([path, rows]) => [path.split("/").at(-1) || "rows", only(rows, fields)]));
}
/** The names that no list has. */
export const unknown = (data, fields) => { const known = new Set(lists(spread(data)).flatMap(([, rows]) => fieldsOf(rows))); return fields.filter((f) => !known.has(f)); };
