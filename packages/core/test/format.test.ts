import { describe, expect, it } from "vitest";
import { formatCell, formatPoint } from "../src/catalog/format.js";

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
