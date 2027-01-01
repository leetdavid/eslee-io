import { Vial } from "@/components/vial";
import { bubbleAt } from "@/lib/balances";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";

type Line = { currency: string; net: number; furthest: number };

/** Your balance, printed on the yellow level: one line and one vial for each currency. */
export function Balances({ lines }: { lines: Line[] }) {
  const open = lines.filter((line) => line.net !== 0);
  if (open.length === 0) return <Balance size="big" say="You are" amount="even" at={50} />;
  return (
    <div className="flex flex-col gap-5">
      {open.map(({ currency, net, furthest }) => {
        const amount = formatMoney(Math.abs(net), currency);
        const alone = amount.length > 12 ? "long" : "big";
        return (
          <Balance
            key={currency}
            size={open.length > 1 ? "small" : alone}
            say={net > 0 ? "You are owed" : "You owe"}
            amount={amount}
            at={bubbleAt(net, furthest)}
          />
        );
      })}
    </div>
  );
}

function Balance(props: {
  size: "big" | "long" | "small";
  say: string;
  amount: string;
  at: number;
}) {
  const { size, say, amount, at } = props;
  return (
    <div className={cn("flex flex-col", size === "small" ? "gap-2" : "gap-3.5")}>
      <p
        className={cn(
          "flex",
          size === "small"
            ? "flex-wrap items-baseline justify-between gap-x-3"
            : "flex-col gap-0.5",
        )}
      >
        <span className="font-medium">{say} </span>
        <span
          className={cn(
            "wide whitespace-nowrap tabular-nums tracking-[-0.02em]",
            size === "big" && "text-2xl",
            size === "long" && "text-xl",
            size === "small" && "text-[24px] leading-[1.3]",
          )}
        >
          {amount}
        </span>
      </p>
      <Vial at={at} />
    </div>
  );
}
