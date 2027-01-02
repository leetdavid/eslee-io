import type { Metadata } from "next";
import Link from "next/link";
import { Activity, CommentForm } from "@/components/activity";
import { Sheet } from "@/components/frame";
import { PhotoTiles } from "@/components/photos";
import { RefreshOnReturn } from "@/components/refresh-on-return";
import { RestoreEntry } from "@/components/restore-entry";
import { Heading } from "@/components/ui";
import { CATEGORY_NAMES } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatFullDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { nameOf, paidText } from "@/lib/names";
import { requireUser } from "@/server/session";
import { api, orNotFound } from "@/trpc/server";

export const metadata: Metadata = { title: "Expense" };

type Props = { params: Promise<{ groupId: string; entryId: string }> };

export default async function EntryPage({ params }: Props) {
  const ids = await params;
  const { groupId, entryId } = ids;
  const path = `/app/${groupId}/e/${entryId}`;
  await requireUser(path);
  const [entry, { name: groupName, people }] = await orNotFound(
    Promise.all([api.entry.read(ids), api.people.list({ groupId })]),
  );
  const isPayment = entry.kind === "payment";
  const person = (id: string | undefined) => people.find((one) => one.id === id);
  const from = person(entry.shares.find((share) => share.paid !== null)?.memberId);
  const to = person(entry.shares.find((share) => share.owed !== null)?.memberId);
  const title = isPayment && from && to ? paidText(from, to) : entry.title;
  // You first, then everyone in the order they were added.
  const rows = people
    .flatMap((one) => {
      const share = entry.shares.find(({ memberId }) => memberId === one.id);
      return share ? [{ ...share, person: one }] : [];
    })
    .sort((a, b) => Number(b.person.isYou) - Number(a.person.isYou));
  const amount = (value: number | null) =>
    value === null ? "" : formatMoney(value, entry.currency);

  return (
    <Sheet
      title={groupName}
      width="wide"
      back={{ href: `/app/${groupId}`, label: groupName }}
      action={
        !entry.isDeleted && (
          <Link
            href={`${path}/edit`}
            className="grid min-h-11 place-items-center px-1 font-semibold underline underline-offset-4 lg:mr-1"
          >
            Edit
          </Link>
        )
      }
    >
      <RefreshOnReturn />
      <div className="grid gap-9 pt-1.5 lg:grid-cols-2 lg:gap-14">
        <section>
          <h2 className="font-semibold text-lg [overflow-wrap:anywhere]">{title}</h2>
          <p
            className={cn(
              "wide mt-1 text-[clamp(28px,11vw,44px)] tabular-nums leading-[1.1] tracking-[-0.02em]",
              entry.isDeleted && "line-through decoration-3",
            )}
          >
            {formatMoney(entry.amount, entry.currency)}
          </p>
          <p className="mt-2 text-muted">
            {isPayment ? "Payment" : CATEGORY_NAMES[entry.category]}, {formatFullDay(entry.date)}
          </p>
          {entry.note && (
            <p className="mt-3.5 whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.note}</p>
          )}
          {entry.photos.length > 0 && <PhotoTiles photos={entry.photos} people={people} />}
          {entry.isDeleted && (
            <div className="mt-3.5 flex flex-col items-start gap-4">
              <p>Deleted. It no longer counts in anyone's balance.</p>
              <RestoreEntry groupId={groupId} entryId={entryId} what={entry.kind} />
            </div>
          )}
          {!isPayment && (
            <table className="mt-6 w-full text-right tabular-nums">
              <thead className="text-muted text-sm">
                <tr className="h-9 border-line border-b">
                  <th scope="col" className="w-full text-left">
                    <span className="sr-only">Person</span>
                  </th>
                  <th scope="col" className="px-4 font-normal">
                    Paid
                  </th>
                  <th scope="col" className="pl-4 font-normal">
                    Share
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.memberId} className="h-12 border-line border-b">
                    <th
                      scope="row"
                      className="py-2.5 text-left font-normal [overflow-wrap:anywhere]"
                    >
                      {nameOf(row.person)}
                    </th>
                    <td className="whitespace-nowrap px-4">{amount(row.paid)}</td>
                    <td className="whitespace-nowrap pl-4">{amount(row.owed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section aria-labelledby="activity">
          <Heading id="activity" className="lg:mt-2">
            Activity
          </Heading>
          <Activity items={entry.activity} people={people} kind={entry.kind} />
          <CommentForm groupId={groupId} entryId={entryId} />
        </section>
      </div>
    </Sheet>
  );
}
