import {
  ArrowRight,
  BedDouble,
  House,
  type LucideIcon,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Ticket,
  TrainFront,
  Utensils,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Category } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";

const ICONS: Record<Category | "payment", LucideIcon> = {
  food: Utensils,
  groceries: ShoppingBasket,
  transport: TrainFront,
  stay: BedDouble,
  home: House,
  fun: Ticket,
  shopping: ShoppingBag,
  other: Receipt,
  payment: ArrowRight,
};

/** One expense or payment in a list. Whatever holds it is the link or the button. */
export function EntryRow(props: {
  icon: Category | "payment";
  title: string;
  amount: number;
  currency: string;
  meta: string;
  side?: ReactNode;
}) {
  const { icon, title, amount, currency, meta, side } = props;
  const Icon = ICONS[icon];
  const line = "flex min-w-0 items-baseline justify-between gap-3.5";
  return (
    <span className="grid min-h-16 grid-cols-[20px_1fr] gap-x-3.5 border-line border-b py-3 text-left">
      <Icon aria-hidden="true" className="mt-px size-5 text-muted" strokeWidth={1.75} />
      <span className={line}>
        <span className="line-clamp-2 min-w-0 font-medium leading-[1.3] [overflow-wrap:anywhere]">
          {title}
        </span>
        <span className="whitespace-nowrap font-semibold tabular-nums leading-[1.3]">
          {formatMoney(amount, currency)}
        </span>
      </span>
      <span className={cn(line, "col-start-2 mt-[3px] text-muted text-sm")}>
        <span className="min-w-0 [overflow-wrap:anywhere]">{meta}</span>
        <span className="whitespace-nowrap tabular-nums">{side}</span>
      </span>
    </span>
  );
}
