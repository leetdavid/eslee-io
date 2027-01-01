import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Message, Slab } from "@/components/frame";
import { JoinForm } from "@/components/join-form";
import { Wordmark } from "@/components/mark";
import { ButtonLink } from "@/components/ui";
import { currentUser } from "@/server/session";
import { ApiProvider } from "@/trpc/react";
import { api } from "@/trpc/server";

// The address is a secret, and a link preview in a chat should not say whose group it is.
export const metadata: Metadata = {
  title: "Join a group",
  robots: { index: false, follow: false },
};

export default async function Join({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [user, invite] = await Promise.all([
    currentUser(),
    api.invite.read({ token }).catch((error) => {
      if (error?.code === "NOT_FOUND" || error?.code === "BAD_REQUEST") return null;
      throw error;
    }),
  ]);
  if (invite?.groupId) redirect(`/app/${invite.groupId}`);
  const path = `/join/${encodeURIComponent(token)}`;
  return (
    <main className="mx-auto flex w-full flex-1 flex-col lg:max-w-[440px] lg:flex-none lg:pt-18">
      <Slab className="pt-1 lg:pt-6">
        <div className="flex min-h-16 items-center lg:min-h-8">
          <Wordmark />
        </div>
        <h1 className="wide mt-2 text-xl [overflow-wrap:anywhere] lg:mt-6">
          {invite ? `Join ${invite.name}` : "This link does not work"}
        </h1>
        {invite && (
          <p className="mt-1.5">
            {invite.peopleCount === 1
              ? "1 person adds expenses here."
              : `${invite.peopleCount} people share expenses here.`}
          </p>
        )}
      </Slab>
      <div className="mx-auto flex w-full max-w-[616px] flex-1 flex-col px-5 pt-7 lg:px-0 lg:pb-16">
        {!invite && (
          <Message
            title="Ask for a new one"
            text="Somebody replaced the invite link, or deleted the group. People in the group can send you the new link."
          >
            <ButtonLink href="/">Open Even</ButtonLink>
          </Message>
        )}
        {invite && !user && (
          <Message
            title="Sign in to join"
            text="You see every expense in the group, and everyone in it sees what you add."
          >
            <ButtonLink href={`/sign-in?${new URLSearchParams({ next: path, create: "" })}`}>
              Create an account
            </ButtonLink>
            <ButtonLink tone="quiet" href={`/sign-in?${new URLSearchParams({ next: path })}`}>
              Sign in
            </ButtonLink>
          </Message>
        )}
        {invite && user && (
          <ApiProvider>
            <JoinForm token={token} free={invite.free} yourName={user.name} />
          </ApiProvider>
        )}
      </div>
    </main>
  );
}
