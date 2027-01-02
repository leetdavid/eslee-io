import type { Metadata } from "next";
import { connection } from "next/server";
import { AppList } from "@/components/app-list";
import { Down } from "@/components/down";
import { Lead, Title } from "@/components/ui";

export const metadata: Metadata = { title: "Sign-in did not work" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function ProblemPage({ searchParams }: { searchParams: Search }) {
  // The addresses of the apps depend on where this runs.
  await connection();
  const { down } = await searchParams;
  return (
    <>
      {down !== undefined ? (
        <Down isSignOut={down === "sign-out"} />
      ) : (
        <>
          <Title>Sign-in did not work</Title>
          <Lead>
            The link was too old or not complete. Open the app again and sign in from there.
          </Lead>
        </>
      )}
      <AppList />
    </>
  );
}
