import type { Metadata } from "next";
import { connection } from "next/server";
import { AppList } from "@/components/app-list";
import { Lead, Title } from "@/components/ui";

export const metadata: Metadata = { title: "Sign-in did not work" };

export default async function ProblemPage() {
  // The addresses of the apps depend on where this runs.
  await connection();
  return (
    <>
      <Title>Sign-in did not work</Title>
      <Lead>The link was too old or not complete. Open the app again and sign in from there.</Lead>
      <AppList />
    </>
  );
}
