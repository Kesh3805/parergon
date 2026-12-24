/** What is wrong with text that is not JSON, worked out by the page and not by the browser, so it reads the same in all of them. */
import { expect, test } from "@playwright/test";
import { faultIn } from "../src/fault";
import { format } from "../src/format";
import { readText } from "../src/own";

const WRONG: [string, string, string][] = [
  ["{ total: 5 }", "total", 'Names need double quotes: "total".'],
  ["{'total': 5}", "'", "Text and names need double quotes."],
  ['{\n  "total": 5,\n  "orders": 3,\n}', ",", "Take out the comma before }."],
  ['{\n  "a": 1\n  "b": 2\n}', '"b"', "A comma is missing before this."],
  ['{"a" 1}', "1", "A colon is missing before this."],
  ['{"a": \n}', "}", "A value is missing here."],
  ['{"a": undefined}', "undefined", "JSON has no undefined. Use null."],
  ['{"a": 2026-01-01}', "2026-01-01", 'If this is text, it needs double quotes: "2026-01-01".'],
  ['{\n  // total\n  "a": 1\n}', "//", "JSON has no comments. Take this one out."],
  ['{"a": "one\n}', '"', "This quote is never closed."],
  ['{"a": "C:\\x"}', '"C:\\x"', "This text holds a character JSON cannot take as it is. Write \\t for a tab and \\\\ for a backslash."],
  ['{"a": [1, 2}', "}", "A [ was opened before this, so ] has to come first."],
  ['{"a": [1, 2]', "{", "This { is never closed."],
  ['{"a":1}\n{"a":2}', "{", "JSON holds one value, and this starts another. Put them in a list, with [ and ] around it."],
  ["month,visits\n2026-01,412", "month,visits", "This looks like CSV. As JSON it is a list with one object for each row."],
  ["<!doctype html>\n<p>502", "<!doctype html>", "This looks like HTML, not JSON. An API often answers with a page like this when a request fails."],
  ['{"a": 1e999}', "1e999", "This number is too large for JavaScript to hold."],
];

test("a mistake is named and its place is found", () => {
  for (const [text, marked, why] of WRONG) {
    const fault = faultIn(text)!;
    expect(fault.why, text).toBe(why);
    expect(text.slice(fault.at, fault.to), text).toBe(marked);
  }
  expect(readText('{\n  "a": 1\n  "b": 2\n}')).toMatchObject({ why: "Line 3: A comma is missing before this." });
  // Whatever JSON.parse refuses has a reason, and nothing it takes does.
  const good = '{"a": [1, -2.5e3, true, null, "x \\"y\\" \\u00e9", {}], "ü": {"b": []}}';
  expect(faultIn(good)).toBeUndefined();
  for (let i = 0; i < good.length; i++) {
    for (const text of [good.slice(0, i), good.slice(0, i) + good.slice(i + 1), `${good.slice(0, i)},${good.slice(i)}`]) {
      let taken = true;
      try {
        JSON.parse(text);
      } catch {
        taken = false;
      }
      if (text.trim() !== "") expect(faultIn(text) === undefined, text).toBe(taken);
    }
  }
});

test("laying JSON out changes its spaces and nothing else", () => {
  const text = '{"id":12345678901234567890,"a":1,"a":2,"s":"x , { y","list":[[],{},[1,2,3]],"rows":[{"name":"one","total":5},{"name":"two","total":7}]}';
  const laid = format(text, 30);
  expect(laid.split("\n").every((line) => line.length <= 31)).toBe(true);
  expect(laid).toContain("12345678901234567890");
  expect(laid.replace(/("(?:[^"\\]|\\.)*")|\s+/g, "$1")).toBe(text);
  expect(format("[".repeat(20_000) + "]".repeat(20_000), 30).length).toBeGreaterThan(40_000);
});

test("what is left out is named, with what would bring it in", () => {
  const left = (data: unknown) => {
    const read = readText(JSON.stringify(data));
    if (!("left" in read)) throw new Error(read.why);
    return read.left;
  };
  expect(left({ issues: [{ key: "A-1", fields: { summary: "Fix", tags: ["a"] } }] })).toEqual([{ path: "/issues/*/fields/tags", why: "a list inside a row, so no single value to show" }]);
  expect(left({ rows: [{ a: { b: { c: { d: { e: { f: 1 } }, g: 2 } } } }] })).toEqual([{ path: "/rows/*/a/b/c/d/e", why: "nested further in than a column can show" }]);
  expect(left({ prices: [[1767225600000, 45.5]] })).toEqual([{ path: "/prices", why: "cells with no names. Say what they are:", fix: 'tidy(result, { "/prices": ["column 1", "column 2"] })' }]);
  expect(left({ orders: { edges: [{ cursor: "a", node: { total: 5 } }] } })).toEqual([]);
  expect(left({ latitude: 5, hourly: { time: ["a", "b"], temp: [4, 6] } })).toEqual([{ path: "/hourly", why: "time and temp are columns. Turn them into rows first:", fix: "hourly.time.map((time, i) => ({ time, temp: hourly.temp[i] }))" }]);
  expect(left(Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`p${i}`, { name: "x", size: i }])))[0]).toMatchObject({ path: "/p12 and /p13" });
  expect(left({ total: 5 })).toEqual([]);
});
