import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntryForm } from "@/components/entry-form";
import { Sheet } from "@/components/frame";
import { photoStore } from "@/server/photo-store";
import { requireUser } from "@/server/session";
import { api } from "@/trpc/server";

export const metadata: Metadata = { title: "Add expense" };

export default async function AddExpense({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  await requireUser(`/app/${groupId}/add`);
  const groups = await api.group.forms();
  const group = groups.find((one) => one.id === groupId);
  if (!group) notFound();
  return (
    <Sheet title="Add expense" width="wide" back={{ href: `/app/${groupId}`, label: group.name }}>
      <EntryForm groups={groups} groupId={groupId} takesPhotos={photoStore() !== null} />
    </Sheet>
  );
}
