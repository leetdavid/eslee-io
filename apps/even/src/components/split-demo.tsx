"use client";

import { useState } from "react";
import { AmountField } from "@/components/amount-field";
import { SelectField } from "@/components/pickers";
import { formatMoney, parseAmount } from "@/lib/money";
import { sharesOf } from "@/lib/split";

const NAMES = ["You", "Theo", "Priya", "Mina", "Sam", "Yuna", "Leo"];
/** From two people to everybody. */
const COUNTS = NAMES.slice(1).map((_, index) => ({
  value: String(index + 2),
  label: String(index + 2),
}));

/** The split from the real app, with nothing to save. */
export function SplitDemo() {
  const [currency, setCurrency] = useState("HKD");
  const [text, setText] = useState("100.00");
  const [count, setCount] = useState(3);

  const parsed = parseAmount(text, currency);
  const amount = "amount" in parsed ? parsed.amount : 0;
  const everyone = NAMES.slice(0, count);
  const shares = sharesOf({
    amount,
    currency,
    payers: [{ id: "You", amount }],
    split: { mode: "equal", people: everyone },
    everyone,
  });
  return (
    <div className="flex flex-col gap-4">
      <AmountField
        currency={currency}
        onCurrency={setCurrency}
        text={text}
        onText={setText}
        problem={"problem" in parsed && text !== "" ? parsed.problem : null}
      />
      <SelectField
        id="people"
        label="People"
        value={String(count)}
        onChange={(value) => setCount(Number(value))}
        options={COUNTS}
      />
      <ul aria-live="polite">
        {shares.map(({ memberId, owed }) => (
          <li
            key={memberId}
            className="flex min-h-13 items-center justify-between gap-3 border-line border-b"
          >
            {memberId === "You" ? "You paid" : memberId}
            <span className="tabular-nums">{formatMoney(owed ?? 0, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
