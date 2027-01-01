import { ChevronDown } from "lucide-react";
import type { Ref } from "react";
import { Problem } from "@/components/ui";
import { cn } from "@/lib/cn";
import { CURRENCIES, currencyName } from "@/lib/currencies";
import { formatAmount, parseAmount } from "@/lib/money";

/** The big amount at the top of a form, with its currency. */
export function AmountField(props: {
  currency: string;
  onCurrency: (currency: string) => void;
  text: string;
  onText: (text: string) => void;
  problem?: string | null;
  autoFocus?: boolean;
  ref?: Ref<HTMLInputElement>;
}) {
  const { currency, onCurrency, text, onText, problem, autoFocus, ref } = props;
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={cn(
          "flex min-h-20 items-center gap-3 rounded-control border border-edge bg-panel pr-4.5 pl-2",
          "has-[input:focus]:border-ink has-[input:focus]:ring-1 has-[input:focus]:ring-ink has-[input:focus]:ring-inset",
          problem && "border-owe",
        )}
      >
        <span className="relative flex min-h-12 flex-none items-center gap-1 rounded-[9px] bg-sunk pr-2 pl-3 font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink">
          <span aria-hidden="true">{currency}</span>
          <ChevronDown aria-hidden="true" className="size-[18px]" />
          <select
            aria-label="Currency"
            value={currency}
            onChange={(event) => onCurrency(event.target.value)}
            className="absolute inset-0 size-full opacity-0"
          >
            <CurrencyOptions />
          </select>
        </span>
        <input
          ref={ref}
          aria-label="Amount"
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "amount-problem" : undefined}
          inputMode="decimal"
          autoComplete="off"
          // biome-ignore lint/a11y/noAutofocus: typing the amount is what this screen is for
          autoFocus={autoFocus}
          placeholder="0"
          maxLength={24}
          value={text}
          onChange={(event) => onText(event.target.value)}
          onBlur={() => onText(tidyAmount(text, currency))}
          className={cn(
            "wide w-full min-w-0 bg-transparent text-right tabular-nums leading-none tracking-[-0.02em] outline-none",
            text.length > 11 ? "text-[26px] sm:text-[40px]" : "text-[40px]",
          )}
        />
      </div>
      {problem && <Problem id="amount-problem">{problem}</Problem>}
    </div>
  );
}

/** "96000" becomes "96,000" once somebody stops typing. Anything unreadable stays as it is. */
export function tidyAmount(text: string, currency: string): string {
  const parsed = parseAmount(text, currency);
  return "amount" in parsed ? formatAmount(parsed.amount, currency) : text;
}

export function CurrencyOptions() {
  return CURRENCIES.map((code) => (
    // The browser and the server may know a currency by slightly different names.
    <option key={code} value={code} suppressHydrationWarning>
      {`${code}, ${currencyName(code)}`}
    </option>
  ));
}
