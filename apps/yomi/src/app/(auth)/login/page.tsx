import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { auth } from "@/server/auth";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  if (await auth.api.getSession({ headers: await headers() })) redirect("/clips");
  const { failed } = await searchParams;
  return (
    <div className="space-y-4 text-center">
      {failed !== undefined && (
        <p className="text-destructive text-sm dark:text-red-400">
          That sign-in did not work. Try again.
        </p>
      )}
      <Button asChild className="w-full">
        {/* Not a Link: it leaves for auth.eslee.io, so there is no page to load ahead. */}
        <a href="/login/start">Sign in</a>
      </Button>
    </div>
  );
}
