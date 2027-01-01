import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/sign-in-form";
import { safeNext } from "@/lib/next-path";
import { currentUser } from "@/server/session";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SignIn({ searchParams }: { searchParams: Search }) {
  const search = await searchParams;
  const next = safeNext(search.next);
  if (await currentUser()) redirect(next);
  return (
    <SignInForm
      next={next}
      isNew={search.create !== undefined}
      hasGoogle={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)}
      failed={search.error !== undefined}
    />
  );
}
