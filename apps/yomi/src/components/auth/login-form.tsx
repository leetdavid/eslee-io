"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn } from "@/lib/auth-client";

const SOCIAL_PROBLEM = "That sign-in did not work. Try again, or use your email.";

/** A provider without credentials has no button, because it could only fail. */
export function LoginForm({
  hasGoogle,
  hasGitHub,
  failed,
}: {
  hasGoogle: boolean;
  hasGitHub: boolean;
  failed: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(failed ? SOCIAL_PROBLEM : "");
  const [loading, setLoading] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await signIn.email({
      email,
      password,
    });

    if (result.error) {
      setError(result.error.message ?? "Failed to sign in");
      setLoading(false);
    } else {
      router.push("/clips");
      router.refresh();
    }
  };

  const handleSocialLogin = async (provider: "google" | "github") => {
    setError("");
    const result = await signIn
      .social({ provider, callbackURL: "/clips", errorCallbackURL: "/login" })
      // Without a connection the call throws instead of answering.
      .catch(() => null);
    if (!result || result.error) setError(SOCIAL_PROBLEM);
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleEmailLogin} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && <p className="text-destructive text-sm dark:text-red-400">{error}</p>}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>

      {(hasGoogle || hasGitHub) && (
        <>
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">Or continue with</span>
            </div>
          </div>

          <div className="flex gap-3">
            {hasGoogle && (
              <Button
                variant="outline"
                type="button"
                className="flex-1"
                onClick={() => handleSocialLogin("google")}
              >
                Google
              </Button>
            )}
            {hasGitHub && (
              <Button
                variant="outline"
                type="button"
                className="flex-1"
                onClick={() => handleSocialLogin("github")}
              >
                GitHub
              </Button>
            )}
          </div>
        </>
      )}

      <p className="text-center text-muted-foreground text-sm">
        Don&apos;t have an account?{" "}
        <Link
          href="/register"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign up
        </Link>
      </p>
    </div>
  );
}
