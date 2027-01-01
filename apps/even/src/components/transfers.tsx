"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Children, type ReactNode, useState } from "react";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";

/** One payment that would settle things. The row opens a form to record it, already filled in. */
export function TransferRow(props: {
  groupId: string;
  from: string;
  to: string;
  amount: number;
  currency: string;
  text: string;
  tone: "owed" | "owe" | "other";
}) {
  const { groupId, from, to, amount, currency, text, tone } = props;
  const query = new URLSearchParams({ from, to, currency, amount: String(amount) });
  return (
    <Link
      href={`/app/${groupId}/settle?${query}`}
      // A list of these would ask the server for every form before anybody taps one.
      prefetch={false}
      className="flex min-h-14 items-center gap-2.5 border-line border-b py-2.5"
    >
      <span className="min-w-0 flex-1 font-medium leading-[1.3] [overflow-wrap:anywhere]">
        {text}
      </span>
      <span
        className={cn(
          "whitespace-nowrap font-semibold tabular-nums",
          tone === "owed" && "text-owed",
          tone === "owe" && "text-owe",
        )}
      >
        {formatMoney(amount, currency)}
      </span>
      <ChevronRight aria-hidden="true" className="size-[18px] flex-none text-muted" />
    </Link>
  );
}

/** The first rows of a list, and a button for the rest. */
export function Capped({ count, children }: { count: number; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const rows = Children.toArray(children);
  const hidden = rows.length - count;
  // A button that saves one row is no shorter than the row.
  if (isOpen || hidden < 2) return rows;
  return (
    <>
      {rows.slice(0, count)}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="min-h-12 self-start font-semibold underline underline-offset-4"
      >
        Show {hidden} more
      </button>
    </>
  );
}
