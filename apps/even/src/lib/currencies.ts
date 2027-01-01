// ISO 4217 currencies people pay with, grouped by the decimal places in real use.
// This follows CLDR, not ISO: ISO still gives the rupiah and the forint two places,
// but nobody prices anything in them. Stored amounts depend on these groups, so
// moving a currency to another one needs a data migration.
const NO_DECIMALS =
  "AFN ALL BIF CLP COP DJF GNF HUF IDR IQD IRR ISK JPY KMF KPW KRW LAK LBP MGA MMK PKR PYG RWF " +
  "SOS SYP UGX VND VUV XAF XOF XPF YER";
const THREE_DECIMALS = "BHD JOD KWD LYD OMR TND";
const TWO_DECIMALS =
  "AED AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CNY " +
  "CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG " +
  "ILS INR JMD KES KGS KHR KYD KZT LKR LRD LSL MAD MDL MKD MNT MOP MRU MUR MVR MWK MXN MYR MZN " +
  "NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE " +
  "SRD SSP STN SVC SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD UYU UZS VES WST XCD XCG ZAR ZMW " +
  "ZWG";

const decimals = new Map<string, number>([
  ...NO_DECIMALS.split(" ").map((code) => [code, 0] as const),
  ...TWO_DECIMALS.split(" ").map((code) => [code, 2] as const),
  ...THREE_DECIMALS.split(" ").map((code) => [code, 3] as const),
]);

export const CURRENCIES = [...decimals.keys()].sort();

export function isCurrency(code: string): boolean {
  return decimals.has(code);
}

/** How many decimal places a currency has: 2 for USD, 0 for KRW, 3 for KWD. */
export function decimalsOf(code: string): number {
  const places = decimals.get(code);
  if (places === undefined) throw new Error(`Unknown currency ${code}`);
  return places;
}

const names = new Intl.DisplayNames("en", { type: "currency" });

export function currencyName(code: string): string {
  return names.of(code) ?? code;
}
