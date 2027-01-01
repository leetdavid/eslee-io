import { describe, expect, it } from "vitest";
import {
  formatAmount,
  formatMoney,
  formatPercent,
  MAX_AMOUNT,
  parseAmount,
  parsePercent,
} from "@/lib/money";

describe("formatMoney", () => {
  it("uses each currency's own decimal places", () => {
    expect(formatMoney(128450, "HKD")).toBe("HK$1,284.50");
    expect(formatMoney(130500, "KRW")).toBe("₩130,500");
    expect(formatMoney(1234, "KWD")).toBe("KWD\u00a01.234");
    expect(formatMoney(128450000, "IDR")).toBe("IDR\u00a0128,450,000");
    expect(formatMoney(5, "USD")).toBe("$0.05");
    expect(formatMoney(0, "USD")).toBe("$0.00");
  });

  it("keeps every digit of the largest amount", () => {
    expect(formatMoney(MAX_AMOUNT - 1, "USD")).toBe("$9,999,999,999.99");
    expect(formatAmount(MAX_AMOUNT - 1, "JPY")).toBe("999,999,999,999");
  });
});

describe("parseAmount", () => {
  it.each([
    ["100", "HKD", 10000],
    ["100.5", "HKD", 10050],
    ["1,284.50", "HKD", 128450],
    ["1.284,50", "EUR", 128450],
    ["1 284,50", "EUR", 128450],
    ["1'284.50", "CHF", 128450],
    ["12,50", "EUR", 1250],
    ["12,5", "EUR", 1250],
    ["1,284", "HKD", 128400],
    ["1,234,567", "KRW", 1234567],
    ["96,000", "KRW", 96000],
    ["150.000", "IDR", 150000],
    ["1.234", "KWD", 1234],
    [".5", "USD", 50],
    ["0.07", "USD", 7],
    ["5.", "USD", 500],
    ["9,999,999,999.99", "USD", 999999999999],
  ])("reads %s %s", (text, currency, amount) => {
    expect(parseAmount(text, currency)).toEqual({ amount });
  });

  it.each([
    ["", "HKD"],
    ["0", "HKD"],
    ["0.00", "HKD"],
    ["-5", "HKD"],
    ["abc", "HKD"],
    ["1e5", "HKD"],
    ["1.234", "HKD"],
    ["10.5", "KRW"],
    ["1,2,3", "HKD"],
    ["1.2.3", "HKD"],
    ["12,34,567", "HKD"],
    ["10,000,000,000.01", "USD"],
    ["99999999999999999999", "KRW"],
  ])("refuses %s %s", (text, currency) => {
    expect(parseAmount(text, currency)).toHaveProperty("problem");
  });

  it("reads back what it writes, in every kind of currency", () => {
    for (const currency of ["KRW", "HKD", "KWD"])
      for (const amount of [1, 7, 10, 99, 100, 101, 999, 1000, 12345, 1234567, MAX_AMOUNT])
        expect(parseAmount(formatAmount(amount, currency), currency)).toEqual({ amount });
  });
});

describe("percentages", () => {
  it("reads two decimal places without rounding", () => {
    expect(parsePercent("33.33")).toBe(3333);
    expect(parsePercent("33,3")).toBe(3330);
    expect(parsePercent("50%")).toBe(5000);
    expect(parsePercent("100")).toBe(10000);
    expect(parsePercent("")).toBe(0);
    expect(parsePercent("0.29")).toBe(29);
  });

  it("refuses what is not a percentage", () => {
    for (const text of ["100.01", "-1", "x", "1.234", "."]) expect(parsePercent(text)).toBeNull();
  });

  it("writes them the short way", () => {
    expect(formatPercent(3333)).toBe("33.33");
    expect(formatPercent(5000)).toBe("50");
    expect(formatPercent(29)).toBe("0.29");
  });
});
