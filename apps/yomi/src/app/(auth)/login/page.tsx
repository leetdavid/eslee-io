import { authOptions } from "@eslee/auth/options";
import { LoginForm } from "@/components/auth/login-form";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const { google, github } = authOptions.socialProviders;
  return (
    <LoginForm
      hasGoogle={Boolean(google)}
      hasGitHub={Boolean(github)}
      failed={(await searchParams).error !== undefined}
    />
  );
}
