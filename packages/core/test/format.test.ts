import { toolWords } from "../src/catalog/format.js";
import { describe, expect, it } from "vitest";
import { formatCell, formatField, formatPoint } from "../src/catalog/format.js";

describe("a moment in a cell", () => {
  it.each([
    ["2026-12-20T23:30:00Z", "Dec 20, 2026, 23:30 UTC"],
    ["2026-12-20T23:30:00.000Z", "Dec 20, 2026, 23:30 UTC"],
    ["2026-12-20T23:30:07Z", "Dec 20, 2026, 23:30:07 UTC"],
    ["2026-12-20T23:30:07.000Z", "Dec 20, 2026, 23:30:07 UTC"],
    // Two events in one second are still two.
    ["2026-12-20T23:30:07.512Z", "Dec 20, 2026, 23:30:07.512 UTC"],
    ["2026-12-20T23:30:00.512Z", "Dec 20, 2026, 23:30:00.512 UTC"],
    // The hour that comes twice when clocks go back.
    ["2026-11-01T01:30:00-04:00", "Nov 1, 2026, 01:30 UTC-04:00"],
    ["2026-11-01T01:30:00-05:00", "Nov 1, 2026, 01:30 UTC-05:00"],
    ["2026-12-20T10:00Z", "Dec 20, 2026, 10:00 UTC"],
    ["2026-12-20T10:00:00.000Z", "Dec 20, 2026, 10:00 UTC"],
    ["2026-12-20 10:00", "Dec 20, 2026, 10:00"],
    ["2026-12-20T00:00:00Z", "Dec 20, 2026, 00:00 UTC"],
    // As it was written: this is another day in UTC, and it stays the day the service said.
    ["2026-12-20T23:30:00-08:00", "Dec 20, 2026, 23:30 UTC-08:00"],
    ["2026-12-20T23:30:00+0530", "Dec 20, 2026, 23:30 UTC+0530"],
    // No zone was given, so none is claimed.
    ["2026-12-20T23:30", "Dec 20, 2026, 23:30"],
    ["2026-12-20 23:30:05", "Dec 20, 2026, 23:30:05"],
  ])("%s is read as %s", (written, read) => {
    expect(formatCell(written)).toBe(read);
    expect(formatPoint(written)).toBe(read);
  });

  it.each(["2026-02-31T10:00:00Z", "2026-13-01T10:00:00Z", "2026-12-20T10:75:00Z", "2026-12-20T10:00:00Z to noon", "2026-12-20T", "at 2026-12-20T10:00Z", "abcdefghijT10:00"])("%s is left as it is", (text) => {
    expect(formatCell(text)).toBe(text);
  });
});

it("a month is written as a chart writes it, only under a name that says month", () => {
  for (const key of ["month", "billing_month", "startMonth", "order.month"]) expect(formatField(key, "2026-12")).toBe("Dec 2026");
  for (const key of ["order", "code", "months", "monthly", "id"]) expect(formatField(key, "2026-12")).toBe("2026-12");
  expect(formatField("month", "2026-13")).toBe("2026-13");
  expect(formatField("month", "December")).toBe("December");
  expect(formatField("month", 12)).toBe("12");
  expect(formatField("month", null)).toBe("—");
  // As the name of its row.
  expect(formatField("month", "2026-12", undefined, true)).toBe("Dec 2026");
});

it("says what a tool is doing, and not what it is called in the code", () => {
  expect(["get_sales", "listOrders", "searchDocs", "mcp__crm__fetch_open_deals", "send_invoice", "search_for_flights"].map((n) => toolWords(n))).toEqual(["Looking up sales…", "Looking up orders…", "Searching docs…", "Looking up open deals…", "Send invoice…", "Searching flights…"]);
  expect(toolWords("get_sales", true, "The server is busy")).toBe("Could not look up sales: The server is busy");
  expect(toolWords("send_invoice", true)).toBe("Send invoice did not work");
  expect(toolWords("__")).toBe("__…");
});
