import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Message, Slab } from "@/components/frame";
import { Wordmark } from "@/components/mark";
import { SignInLink } from "@/components/ui";
import { safeNext } from "@/lib/next-path";
import { currentUser } from "@/server/session";

export const metadata: Metadata = { title: "Not signed in", robots: { index: false } };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SignInFailed({ searchParams }: { searchParams: Search }) {
  const next = safeNext((await searchParams).next);
  // Two sign-ins at the same time end here with one that worked.
  if (await currentUser()) redirect(next);
  return (
    <main className="mx-auto flex w-full flex-1 flex-col lg:max-w-[440px] lg:flex-none lg:pt-18">
      <Slab className="pt-1 lg:pt-6">
        <div className="flex min-h-16 items-center lg:min-h-8">
          <Wordmark />
        </div>
        <h1 className="wide mt-2 text-xl lg:mt-6">You are not signed in</h1>
      </Slab>
      <div className="mx-auto flex w-full max-w-[616px] flex-1 flex-col px-5 pt-7 lg:px-0 lg:pb-16">
        <Message
          title="That did not work"
          text="The sign-in stopped halfway, or it took longer than 10 minutes."
        >
          <SignInLink next={next}>Try again</SignInLink>
        </Message>
      </div>
    </main>
  );
}
