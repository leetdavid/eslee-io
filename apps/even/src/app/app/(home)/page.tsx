import { ChevronRight } from "lucide-react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Balances } from "@/components/balance";
import { BottomBar, Message, Overview, Slab } from "@/components/frame";
import { Wordmark } from "@/components/mark";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { Capped, TransferRow } from "@/components/transfers";
import { ButtonLink } from "@/components/ui";
import { paysText } from "@/lib/names";
import { requireUser } from "@/server/session";
import { api } from "@/trpc/server";

export const metadata: Metadata = { title: "Your groups" };
export const viewport: Viewport = { themeColor: "#ffd21f" };

export default async function Home() {
  const user = await requireUser("/app");
  const { groups, totals } = await api.group.list();
  // The group used last, which the form can change.
  const add = groups[0] && `/app/${groups[0].id}/add`;
  const lines = totals.map(({ currency, owed, owe }) => ({
    currency,
    net: owed - owe,
    furthest: owed + owe,
  }));
  return (
    <Overview
      slab={
        <Slab className="lg:pt-6">
          <div className="flex min-h-17 items-center justify-between gap-6 lg:hidden">
            <Wordmark />
            <Link href="/app/account" className="truncate py-3 font-semibold">
              {user.name}
            </Link>
          </div>
          <h1 className="sr-only">Your groups</h1>
          <Balances lines={lines} />
          {add && (
            <ButtonLink tone="print" href={add} prefetch className="mt-6 w-full max-lg:hidden">
              Add expense
            </ButtonLink>
          )}
        </Slab>
      }
    >
      <RefreshOnReturn />
      <div className="mx-auto flex w-full max-w-[616px] flex-1 flex-col px-5 lg:max-w-none lg:px-0">
        {groups.length === 0 ? (
          <div className="py-7">
            <Message
              title="Start a group"
              text="For a trip, a flat or a night out. If a friend already made one, ask them for its link."
            >
              <ButtonLink href="/app/new">New group</ButtonLink>
            </Message>
          </div>
        ) : (
          <>
            <ul>
              {groups.map((group) => (
                <li key={group.id} className="pt-3 pb-4 lg:pt-0 lg:pb-7">
                  <h2>
                    <Link
                      href={`/app/${group.id}`}
                      className="flex min-h-13 items-center justify-between gap-3"
                    >
                      <span className="wide min-w-0 text-[21px] leading-tight [overflow-wrap:anywhere]">
                        {group.name}
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-5 flex-none"
                        strokeWidth={2.5}
                      />
                    </Link>
                  </h2>
                  {group.payments.length === 0 && <p className="text-muted">You are even.</p>}
                  <Capped count={5}>
                    {group.payments.map((payment) => {
                      const you = { name: user.name, isYou: true };
                      const other = { name: payment.name, isYou: false };
                      return (
                        <TransferRow
                          key={payment.currency + payment.other}
                          groupId={group.id}
                          from={payment.youPay ? payment.you : payment.other}
                          to={payment.youPay ? payment.other : payment.you}
                          amount={payment.amount}
                          currency={payment.currency}
                          text={payment.youPay ? paysText(you, other) : paysText(other, you)}
                          tone={payment.youPay ? "owe" : "owed"}
                        />
                      );
                    })}
                  </Capped>
                </li>
              ))}
            </ul>
            <ButtonLink tone="quiet" href="/app/new" className="mt-1 mb-4 self-start">
              New group
            </ButtonLink>
            {add && (
              <BottomBar className="lg:hidden">
                <ButtonLink href={add} prefetch className="w-full">
                  Add expense
                </ButtonLink>
              </BottomBar>
            )}
          </>
        )}
      </div>
    </Overview>
  );
}
