import { describe, expect, it } from "vitest";
import {
  formatDay,
  formatDayWithYear,
  formatFullDay,
  formatMonth,
  isDay,
  localDate,
  today,
  weekStartsOn,
} from "@/lib/dates";

describe("dates", () => {
  it("writes a calendar day the same in every time zone", () => {
    expect(formatDay("2026-12-01")).toBe("1 Dec");
    expect(formatDayWithYear("2026-12-14")).toBe("14 Dec 2026");
    expect(formatFullDay("2026-12-12")).toBe("Saturday 12 December 2026");
    expect(formatMonth("2026-12-31")).toBe("December 2026");
  });

  it("uses the person's own day", () => {
    expect(today(new Date(2026, 11, 4, 23, 59))).toBe("2026-12-04");
  });

  it("gives a date picker the same day, and takes it back", () => {
    const picked = localDate("2026-12-14");
    expect([picked.getFullYear(), picked.getMonth(), picked.getDate()]).toEqual([2026, 11, 14]);
    expect(today(localDate("2027-01-01"))).toBe("2027-01-01");
  });

  it("starts the week where the language starts it", () => {
    expect(weekStartsOn("en-US")).toBe(0);
    expect(weekStartsOn("en-GB")).toBe(1);
    expect(weekStartsOn("ko-KR")).toBe(0);
  });

  it("starts the week on Sunday for a language Intl refuses", () => {
    expect(weekStartsOn("en-US@posix")).toBe(0);
    expect(weekStartsOn("")).toBe(0);
  });

  it("refuses days that do not exist", () => {
    expect(isDay("2028-02-29")).toBe(true);
    for (const text of ["2026-02-29", "2026-13-01", "26-01-01", "2026-1-1", ""])
      expect(isDay(text)).toBe(false);
  });
});
