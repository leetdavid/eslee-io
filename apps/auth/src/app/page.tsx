import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Account } from "@/components/account";
import { AppList } from "@/components/app-list";
import { getAuth } from "@/server/auth";

export default async function Home() {
  // Read first, so that a build, which has no database, leaves this page to the visit.
  const visit = await headers();
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: visit });
  if (!session) redirect("/sign-in");
  return (
    <Account email={session.user.email}>
      <AppList />
    </Account>
  );
}
