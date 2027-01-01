import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/mark";
import { cn } from "@/lib/cn";

/** The yellow level your balance is printed on: across the top of a phone, a card on a desk. */
export function Slab({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("on-body rounded-b-slab px-5 pb-7 lg:rounded-slab lg:px-6", className)}>
      <div className="mx-auto max-w-xl">{children}</div>
    </section>
  );
}

/** Home and a group: the level on the left and the list on the right, or one above the other. */
export function Overview({ slab, children }: { slab: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[1168px] flex-1 flex-col lg:grid lg:grid-cols-[400px_1fr] lg:content-start lg:items-start lg:gap-x-[72px] lg:px-6 lg:pt-4 lg:pb-16">
      {slab}
      {children}
    </main>
  );
}

const WIDTHS = { narrow: "lg:max-w-[568px]", wide: "lg:max-w-[1008px]" };

/** Every other screen: a back arrow, a title and one column or two. */
export function Sheet(props: {
  title: string;
  back: { href: string; label: string };
  action?: ReactNode;
  width?: keyof typeof WIDTHS;
  children: ReactNode;
}) {
  const { title, back, action, width = "narrow", children } = props;
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-[616px] flex-1 flex-col px-5 pb-6 lg:px-6 lg:pt-2 lg:pb-16",
        WIDTHS[width],
      )}
    >
      <div className="-ml-3 flex min-h-14 flex-none items-center gap-1">
        <Link href={back.href} aria-label={back.label} className="grid size-11 place-items-center">
          <ArrowLeft aria-hidden="true" className="size-[22px]" />
        </Link>
        <h1 className="line-clamp-2 min-w-0 flex-1 font-semibold text-[17px] leading-tight [overflow-wrap:anywhere]">
          {title}
        </h1>
        {action}
      </div>
      {children}
    </main>
  );
}

/** Holds a phone's main button at the bottom of the screen, where a thumb is. */
export function BottomBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-10 mt-auto bg-ground pt-3 pb-[max(20px,env(safe-area-inset-bottom))]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Across the top on a desk. On a phone, each screen has its own bar. */
export function Header({ name }: { name: string }) {
  return (
    <header className="mx-auto hidden h-18 w-full max-w-[1168px] flex-none items-center justify-between gap-6 px-6 lg:flex">
      <Link href="/app" aria-label="Even, your groups">
        <Wordmark />
      </Link>
      <Link href="/app/account" className="truncate py-2 font-semibold">
        {name}
      </Link>
    </header>
  );
}

/** One thing to read and one thing to do, for when there is nothing else to show. */
export function Message({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex flex-col gap-2">
        <h2 className="wide text-[21px] leading-tight">{title}</h2>
        <p className="text-muted">{text}</p>
      </div>
      {children}
    </div>
  );
}
