import { describe, expect, it } from "vitest";
import { formatDay, formatFullDay, formatMonth, isDay, today } from "@/lib/dates";

describe("dates", () => {
  it("writes a calendar day the same in every time zone", () => {
    expect(formatDay("2026-12-01")).toBe("1 Dec");
    expect(formatFullDay("2026-12-12")).toBe("Saturday 12 December 2026");
    expect(formatMonth("2026-12-31")).toBe("December 2026");
  });

  it("uses the person's own day", () => {
    expect(today(new Date(2026, 11, 4, 23, 59))).toBe("2026-12-04");
  });

  it("refuses days that do not exist", () => {
    expect(isDay("2028-02-29")).toBe(true);
    for (const text of ["2026-02-29", "2026-13-01", "26-01-01", "2026-1-1", ""])
      expect(isDay(text)).toBe(false);
  });
});
