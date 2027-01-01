import type { Metadata } from "next";
import { Sheet } from "@/components/frame";
import { type Payment, PaymentForm } from "@/components/payment-form";
import { isCurrency } from "@/lib/currencies";
import { MAX_AMOUNT } from "@/lib/money";
import type { RouterOutputs } from "@/server/router";
import { requireUser } from "@/server/session";
import { api, orNotFound } from "@/trpc/server";

export const metadata: Metadata = { title: "Record a payment" };

type Group = RouterOutputs["group"]["read"];
type Search = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ groupId: string }>; searchParams: Promise<Search> };

export default async function RecordPayment({ params, searchParams }: Props) {
  const { groupId } = await params;
  await requireUser(`/app/${groupId}/settle`);
  const group = await orNotFound(api.group.read({ groupId, count: 1 }));
  // Somebody who was taken out can still settle what is left between them and the group.
  const open = new Set(
    group.settlements.flatMap(({ transfers }) => transfers.flatMap(({ from, to }) => [from, to])),
  );
  const people = group.people.filter((person) => !person.isRemoved || open.has(person.id));
  return (
    <Sheet title="Record a payment" back={{ href: `/app/${groupId}`, label: group.name }}>
      <PaymentForm
        groupId={groupId}
        people={people}
        start={startWith(await searchParams, group, people)}
      />
    </Sheet>
  );
}

/** The payment somebody tapped, or the first one you would make, or nothing but you. */
function startWith(search: Search, group: Group, people: Group["people"]): Payment {
  const { from, to, currency, amount } = search;
  const isHere = (id: unknown): id is string => people.some((person) => person.id === id);
  if (isHere(from) && isHere(to) && typeof currency === "string" && isCurrency(currency)) {
    const value = Number(amount);
    const isAmount = Number.isSafeInteger(value) && value > 0 && value <= MAX_AMOUNT;
    return { from, to, currency, amount: isAmount ? value : null };
  }
  const you = people.find((person) => person.isYou)?.id ?? "";
  for (const settlement of group.settlements) {
    const yours = settlement.transfers.find((transfer) => transfer.from === you);
    if (yours) return { ...yours, currency: settlement.currency };
  }
  const other = people.find((person) => !person.isYou)?.id ?? you;
  return { from: you, to: other, currency: group.currency, amount: null };
}
