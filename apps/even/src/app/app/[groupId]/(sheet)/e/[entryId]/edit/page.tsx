import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EntryForm } from "@/components/entry-form";
import { Sheet } from "@/components/frame";
import { PaymentForm } from "@/components/payment-form";
import { photoStore } from "@/server/photo-store";
import { requireUser } from "@/server/session";
import { api, orNotFound } from "@/trpc/server";

export const metadata: Metadata = { title: "Edit expense" };

type Props = { params: Promise<{ groupId: string; entryId: string }> };

export default async function EditEntry({ params }: Props) {
  const ids = await params;
  const { groupId, entryId } = ids;
  const path = `/app/${groupId}/e/${entryId}`;
  await requireUser(`${path}/edit`);
  const [entry, groups] = await orNotFound(Promise.all([api.entry.read(ids), api.group.forms()]));
  const group = groups.find((one) => one.id === groupId);
  if (!group) notFound();
  if (entry.isDeleted) redirect(path);

  if (entry.kind === "expense")
    return (
      <Sheet title="Edit expense" width="wide" back={{ href: path, label: entry.title }}>
        <EntryForm
          groups={[group]}
          groupId={groupId}
          entry={entry}
          takesPhotos={photoStore() !== null}
        />
      </Sheet>
    );
  const from = entry.shares.find((share) => share.paid !== null)?.memberId ?? "";
  const to = entry.shares.find((share) => share.owed !== null)?.memberId ?? "";
  return (
    <Sheet title="Edit payment" back={{ href: path, label: "Payment" }}>
      <PaymentForm
        groupId={groupId}
        people={group.people.filter(
          (person) => !person.isRemoved || person.id === from || person.id === to,
        )}
        start={{ from, to, currency: entry.currency, amount: entry.amount }}
        entry={entry}
      />
    </Sheet>
  );
}
