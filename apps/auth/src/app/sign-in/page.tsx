import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/sign-in-form";
import { findApp } from "@/lib/apps";
import { getAuth } from "@/server/auth";
import { canSendCodes } from "@/server/email";

export const metadata: Metadata = { title: "Sign in" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SignIn({ searchParams }: { searchParams: Search }) {
  const { client_id, error } = await searchParams;
  const app = findApp(typeof client_id === "string" ? client_id : null);
  // An app sends people here only when they have to sign in.
  if (!app) {
    const auth = await getAuth();
    if (await auth.api.getSession({ headers: await headers() })) redirect("/");
  }
  return (
    <SignInForm
      app={app?.name}
      hasGoogle={Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)}
      hasEmail={canSendCodes()}
      failed={error !== undefined}
    />
  );
}
