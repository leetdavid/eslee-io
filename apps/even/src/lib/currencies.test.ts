import { describe, expect, it } from "vitest";
import { CURRENCIES, currencyName, decimalsOf, isCurrency } from "@/lib/currencies";
import { formatMoney } from "@/lib/money";

describe("currencies", () => {
  it("knows won and yen have no minor unit", () => {
    expect(decimalsOf("KRW")).toBe(0);
    expect(decimalsOf("JPY")).toBe(0);
    expect(decimalsOf("HKD")).toBe(2);
    expect(decimalsOf("KWD")).toBe(3);
  });

  it("writes every currency with its own decimal places, whatever the platform thinks", () => {
    for (const code of CURRENCIES) {
      const places = decimalsOf(code);
      const digits = /\.(\d+)$/.exec(formatMoney(1, code))?.[1] ?? "";
      expect([code, digits.length]).toEqual([code, places]);
    }
  });

  it("lists each currency once and refuses anything else", () => {
    expect(new Set(CURRENCIES).size).toBe(CURRENCIES.length);
    expect(isCurrency("hkd")).toBe(false);
    expect(isCurrency("XXX")).toBe(false);
    expect(() => decimalsOf("XXX")).toThrow();
    expect(currencyName("KRW")).toBe("South Korean Won");
  });
});
