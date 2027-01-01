import type { Metadata } from "next";
import { Sheet } from "@/components/frame";
import { DeletedList, GroupForm, LeaveOrDelete } from "@/components/group-settings";
import { requireUser } from "@/server/session";
import { api, orNotFound } from "@/trpc/server";

export const metadata: Metadata = { title: "Group settings" };

export default async function GroupSettings({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  await requireUser(`/app/${groupId}/settings`);
  const group = await orNotFound(api.group.settings({ groupId }));
  return (
    <Sheet title="Group settings" back={{ href: `/app/${groupId}`, label: group.name }}>
      <GroupForm groupId={groupId} name={group.name} currency={group.currency} />
      {group.deleted.length > 0 && (
        <DeletedList groupId={groupId} deleted={group.deleted} people={group.people} />
      )}
      <LeaveOrDelete
        groupId={groupId}
        name={group.name}
        canLeave={group.canLeave}
        canDelete={group.isAdmin}
      />
    </Sheet>
  );
}
