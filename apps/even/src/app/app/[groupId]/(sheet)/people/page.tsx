import type { Metadata } from "next";
import { headers } from "next/headers";
import { Sheet } from "@/components/frame";
import { InviteLink } from "@/components/invite-link";
import { PeopleList } from "@/components/people-list";
import { Heading } from "@/components/ui";
import { requireUser } from "@/server/session";
import { api, orNotFound } from "@/trpc/server";

export const metadata: Metadata = { title: "People" };

export default async function People({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  await requireUser(`/app/${groupId}/people`);
  const group = await orNotFound(api.people.list({ groupId }));
  const requested = await headers();
  const host = requested.get("host") ?? "even.eslee.io";
  const scheme = requested.get("x-forwarded-proto") ?? "http";
  return (
    <Sheet title={`People in ${group.name}`} back={{ href: `/app/${groupId}`, label: group.name }}>
      <InviteLink
        groupId={groupId}
        groupName={group.name}
        url={`${scheme}://${host}/join/${group.inviteToken}`}
        isAdmin={group.isAdmin}
      />
      <section aria-labelledby="people" className="mt-9">
        <Heading id="people" className="mb-1">
          People
        </Heading>
        <PeopleList groupId={groupId} people={group.people} isAdmin={group.isAdmin} />
      </section>
    </Sheet>
  );
}
