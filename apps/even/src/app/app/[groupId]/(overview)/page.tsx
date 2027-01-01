import { ArrowLeft, Settings2, UserPlus } from "lucide-react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Balances } from "@/components/balance";
import { EntryRow } from "@/components/entry-row";
import { BottomBar, Message, Overview, Slab } from "@/components/frame";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { Capped, TransferRow } from "@/components/transfers";
import { ButtonLink, Heading } from "@/components/ui";
import { formatDay, formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { listOf, nameIn, nameOf, paidText, paysText } from "@/lib/names";
import type { RouterOutputs } from "@/server/router";
import { requireUser } from "@/server/session";
import { api, orNotFound } from "@/trpc/server";

export const metadata: Metadata = { title: "Group" };
export const viewport: Viewport = { themeColor: "#ffd21f" };

const PAGE = 30;
const TRANSFERS = 5;

type Group = RouterOutputs["group"]["read"];
type Props = {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function GroupPage({ params, searchParams }: Props) {
  const { groupId } = await params;
  await requireUser(`/app/${groupId}`);
  const count = Math.min(Math.max(Number((await searchParams).show) || PAGE, PAGE), 5000);
  const group = await orNotFound(api.group.read({ groupId, count: Math.floor(count) }));
  const person = personIn(group);

  const transfers = group.settlements
    .flatMap(({ currency, transfers }) => transfers.map((one) => ({ ...one, currency })))
    .map((one) => ({ ...one, payer: person(one.from), payee: person(one.to) }))
    // Yours first.
    .sort((a, b) => Number(isYours(b)) - Number(isYours(a)));
  const months = byMonth(group.entries);

  return (
    <Overview
      slab={
        <div className="lg:flex lg:flex-col lg:gap-9">
          <Slab className="lg:pt-3">
            <div className="-mx-3 flex min-h-17 items-center lg:min-h-14">
              <Link href="/app" aria-label="Your groups" className={icon}>
                <ArrowLeft aria-hidden="true" className="size-[22px]" />
              </Link>
              <h1 className="wide line-clamp-2 min-w-0 flex-1 text-lg leading-[1.2] [overflow-wrap:anywhere]">
                {group.name}
              </h1>
              <Link href={`/app/${groupId}/people`} aria-label="People" className={icon}>
                <UserPlus aria-hidden="true" className="size-[22px]" />
              </Link>
              <Link href={`/app/${groupId}/settings`} aria-label="Group settings" className={icon}>
                <Settings2 aria-hidden="true" className="size-[22px]" />
              </Link>
            </div>
            <div className="lg:mt-2">
              <Balances lines={group.settlements} />
            </div>
            <ButtonLink
              tone="print"
              href={`/app/${groupId}/add`}
              prefetch
              className="mt-6 w-full max-lg:hidden"
            >
              Add expense
            </ButtonLink>
          </Slab>
          {transfers.length > 0 && (
            <section
              aria-labelledby="who-pays"
              className="mx-auto flex w-full max-w-[616px] flex-col px-5 pt-7 lg:px-0 lg:pt-0"
            >
              <Heading id="who-pays" className="mb-1.5">
                Who pays whom
              </Heading>
              <Capped count={TRANSFERS}>
                {transfers.map((one) => (
                  <TransferRow
                    key={one.currency + one.from + one.to}
                    groupId={groupId}
                    from={one.from}
                    to={one.to}
                    amount={one.amount}
                    currency={one.currency}
                    text={paysText(one.payer, one.payee)}
                    tone={one.payer.isYou ? "owe" : one.payee.isYou ? "owed" : "other"}
                  />
                ))}
              </Capped>
              <ButtonLink
                tone="quiet"
                href={`/app/${groupId}/settle`}
                className="mt-3.5 self-start"
              >
                Record a payment
              </ButtonLink>
            </section>
          )}
        </div>
      }
    >
      <RefreshOnReturn />
      <div className="mx-auto flex w-full max-w-[616px] flex-1 flex-col px-5 pt-7 lg:max-w-none lg:px-0 lg:pt-2.5">
        {group.entries.length === 0 && (
          <Message
            title="No expenses yet"
            text="Add the first one now. You can send the invite link any time."
          >
            <ButtonLink tone="quiet" href={`/app/${groupId}/people`}>
              Invite people
            </ButtonLink>
          </Message>
        )}
        {months.map(([month, entries]) => (
          <section key={month} className="mb-7">
            <Heading>{month}</Heading>
            <ul>
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Link href={`/app/${groupId}/e/${entry.id}`} prefetch={false} className="block">
                    <EntryRow {...rowFor(entry, person)} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {group.hasOlder && (
          <ButtonLink
            tone="quiet"
            href={`/app/${groupId}?show=${group.entries.length + PAGE}`}
            scroll={false}
            replace
            className="mb-4 self-start"
          >
            Show older
          </ButtonLink>
        )}
        <BottomBar className="lg:hidden">
          <ButtonLink href={`/app/${groupId}/add`} prefetch className="w-full">
            Add expense
          </ButtonLink>
        </BottomBar>
      </div>
    </Overview>
  );
}

const icon = "grid size-11 flex-none place-items-center";

type Person = Group["people"][number];
type Entry = Group["entries"][number];
const isYours = (one: { payer: Person; payee: Person }) => one.payer.isYou || one.payee.isYou;

const personIn = (group: Group) => {
  const byId = new Map(group.people.map((person) => [person.id, person]));
  return (id: string) => {
    const person = byId.get(id);
    if (!person) throw new Error("An entry names somebody who was never in the group");
    return person;
  };
};

function byMonth(entries: Entry[]): [string, Entry[]][] {
  const months = new Map<string, Entry[]>();
  for (const entry of entries) {
    const month = formatMonth(entry.date);
    months.set(month, [...(months.get(month) ?? []), entry]);
  }
  return [...months];
}

function rowFor(entry: Entry, person: (id: string) => Person) {
  const payers = entry.shares.filter((share) => share.paid !== null);
  const { amount, currency } = entry;
  const day = formatDay(entry.date);
  if (entry.kind === "payment") {
    const [from] = payers;
    const to = entry.shares.find((share) => share.owed !== null);
    const title = from && to ? paidText(person(from.memberId), person(to.memberId)) : "Payment";
    return { icon: "payment" as const, title, amount, currency, meta: day };
  }
  const names = payers.map((share) => person(share.memberId));
  const who =
    names.length > 2
      ? `${names.length} people`
      : listOf(names.map((one, index) => (index === 0 && !one.isYou ? nameOf(one) : nameIn(one))));
  return {
    icon: entry.category,
    title: entry.title,
    amount,
    currency,
    meta: `${day}, ${who} paid`,
    side: <YourSide entry={entry} person={person} />,
  };
}

/** What one expense did to your balance. It stays true after everybody has paid. */
function YourSide({ entry, person }: { entry: Entry; person: (id: string) => Person }) {
  const yours = entry.shares.find((share) => person(share.memberId).isYou);
  if (!yours) return "not yours";
  const net = (yours.paid ?? 0) - (yours.owed ?? 0);
  if (net === 0) return "even";
  return (
    <span className={net > 0 ? "text-owed" : "text-owe"}>
      {net > 0 ? "you lent " : "you borrowed "}
      {formatMoney(Math.abs(net), entry.currency)}
    </span>
  );
}
