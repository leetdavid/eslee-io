import { decimalsOf } from "@/lib/currencies";

// An amount is always a whole number of minor units (cents for USD, won for KRW)
// next to its currency. Nothing in Even adds amounts of two currencies together.

/** The largest single amount, which keeps every sum in a group far inside exact integers. */
export const MAX_AMOUNT = 1_000_000_000_000;

/** 128450 in HKD becomes "1284.50". */
function toDecimal(amount: number, currency: string): string {
  const places = decimalsOf(currency);
  const digits = Math.abs(amount)
    .toString()
    .padStart(places + 1, "0");
  const whole = digits.slice(0, digits.length - places);
  const sign = amount < 0 ? "-" : "";
  return places === 0 ? sign + whole : `${sign}${whole}.${digits.slice(-places)}`;
}

/** "HK$1,284.50". */
export function formatMoney(amount: number, currency: string): string {
  return format(amount, currency, { style: "currency", currency });
}

/** "1,284.50", the way an amount field shows it. */
export function formatAmount(amount: number, currency: string): string {
  return format(amount, currency, {});
}

function format(amount: number, currency: string, options: Intl.NumberFormatOptions): string {
  // Browsers and Node disagree about some currencies' decimal places, so they are always stated.
  const places = decimalsOf(currency);
  return new Intl.NumberFormat("en", {
    ...options,
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(
    // The decimal string goes in as it is, so no floating-point number touches the amount.
    toDecimal(amount, currency) as Intl.StringNumericLiteral,
  );
}

export type ParsedAmount = { amount: number } | { problem: string };

/**
 * Reads an amount someone typed. Takes "1,284.50", "1284.5", "1 284,50" and "12,50".
 * A lone comma before exactly three digits separates thousands. So does a lone point, when
 * the currency has no decimal places for it to mean anything else.
 */
export function parseAmount(text: string, currency: string): ParsedAmount {
  const places = decimalsOf(currency);
  const typed = text.replace(/[\s'’]/g, "");
  if (typed === "") return { problem: "Enter an amount." };
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(typed)) return { problem: "Use numbers only." };

  const lastDot = typed.lastIndexOf(".");
  const lastComma = typed.lastIndexOf(",");
  let point = -1;
  if (lastDot >= 0 && lastComma >= 0) point = Math.max(lastDot, lastComma);
  else if (lastDot >= 0)
    point =
      typed.indexOf(".") !== lastDot || (places === 0 && typed.length - lastDot - 1 === 3)
        ? -1
        : lastDot;
  else if (lastComma >= 0 && typed.indexOf(",") === lastComma)
    point = typed.length - lastComma - 1 === 3 && lastComma > 0 ? -1 : lastComma;

  const separator = point >= 0 ? typed[point] : null;
  const whole = point >= 0 ? typed.slice(0, point) : typed;
  const fraction = point >= 0 ? typed.slice(point + 1) : "";
  // Whatever is left in the whole part must be thousands, in groups of three.
  const groups = whole.split(/[.,]/);
  const grouped =
    groups.length === 1 ||
    (!whole.includes(separator ?? " ") && /^\d{1,3}([.,]\d{3})+$/.test(whole));
  if (!grouped || /\D/.test(fraction)) return { problem: "Check the commas and points." };

  if (fraction.length > places)
    return {
      problem:
        places === 0
          ? `${currency} has no decimal places.`
          : `${currency} has ${places} decimal places.`,
    };
  const amount = BigInt(groups.join("") + fraction.padEnd(places, "0") || "0");
  if (amount === 0n) return { problem: "Enter an amount above zero." };
  if (amount > BigInt(MAX_AMOUNT))
    return { problem: `The most is ${formatMoney(MAX_AMOUNT, currency)}.` };
  return { amount: Number(amount) };
}

/** Reads "33.33" as 3333 hundredths of a percent. Blank is 0; null is not a percentage. */
export function parsePercent(text: string): number | null {
  const typed = text.replace(/[\s%]/g, "").replace(",", ".");
  if (typed === "") return 0;
  const match = /^(\d{1,3})?(?:\.(\d{0,2}))?$/.exec(typed);
  if (!match || typed === ".") return null;
  const value = Number(match[1] ?? 0) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return value > 10_000 ? null : value;
}

/** 3333 becomes "33.33", and 5000 becomes "50". */
export function formatPercent(percent: number): string {
  return String(percent / 100);
}
