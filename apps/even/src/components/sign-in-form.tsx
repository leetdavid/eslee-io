"use client";

import { createAuthClient } from "better-auth/react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Slab } from "@/components/frame";
import { Wordmark } from "@/components/mark";
import { Button, Problem, TextField } from "@/components/ui";
import { Vial } from "@/components/vial";

const auth = createAuthClient();

const PROBLEMS: Record<string, string> = {
  INVALID_EMAIL: "Check the email address.",
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "There is already an account with this email. Sign in.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters for the password.",
  PASSWORD_TOO_LONG: "Use at most 128 characters for the password.",
};

export function SignInForm(props: {
  next: string;
  isNew: boolean;
  hasGoogle: boolean;
  failed: boolean;
}) {
  const { next, isNew, hasGoogle, failed } = props;
  const [problem, setProblem] = useState(failed ? "Google did not sign you in. Try again." : null);
  const [isBusy, setIsBusy] = useState(false);
  const title = isNew ? "Create an account" : "Sign in";

  async function run(attempt: () => Promise<{ error: { code?: string; status: number } | null }>) {
    setProblem(null);
    setIsBusy(true);
    const { error } = await attempt().catch(() => ({ error: { status: 0 } as const }));
    if (!error) return true;
    setIsBusy(false);
    const code = "code" in error ? error.code : undefined;
    // An account made with Google has no password, and the answer cannot say which it is.
    const hint =
      hasGoogle && code === "INVALID_EMAIL_OR_PASSWORD"
        ? " If you have used Google here, continue with Google."
        : "";
    setProblem(
      error.status === 429
        ? "Too many tries. Wait a few minutes, then try again."
        : ((code && PROBLEMS[code]) || "That did not work. Check your connection and try again.") +
            hint,
    );
    return false;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    const name = String(form.get("name") ?? "").trim();
    if (isNew && !name) return setProblem("Enter your name.");
    if (!email) return setProblem("Enter your email.");
    if (!password) return setProblem("Enter your password.");
    const isIn = await run(() =>
      isNew ? auth.signUp.email({ name, email, password }) : auth.signIn.email({ email, password }),
    );
    // A full load, so nothing rendered for a signed-out visitor is kept.
    if (isIn) window.location.assign(next);
  }

  const other = `/sign-in?${new URLSearchParams({ next, ...(isNew ? {} : { create: "" }) })}`;
  return (
    <main className="mx-auto w-full flex-1 pb-16 lg:max-w-[440px] lg:pt-18">
      <Slab className="pt-1 lg:pt-6">
        <div className="flex min-h-16 items-center lg:min-h-8">
          <Wordmark />
        </div>
        <h1 className="wide mt-2 mb-3.5 text-xl lg:mt-6">{title}</h1>
        <Vial at={50} />
      </Slab>
      <div className="mx-auto flex max-w-[616px] flex-col gap-4.5 px-5 pt-7 lg:px-0">
        {hasGoogle && (
          <>
            <Button
              tone="outline"
              disabled={isBusy}
              onClick={() =>
                run(() =>
                  auth.signIn.social({
                    provider: "google",
                    callbackURL: next,
                    errorCallbackURL: `/sign-in?${new URLSearchParams({ next })}`,
                  }),
                )
              }
            >
              <GoogleLogo />
              Continue with Google
            </Button>
            <p className="text-center text-muted text-sm">or with your email</p>
          </>
        )}
        <form noValidate onSubmit={submit} className="flex flex-col gap-4.5">
          {isNew && (
            <TextField id="name" name="name" label="Your name" autoComplete="name" maxLength={60} />
          )}
          <TextField id="email" name="email" type="email" label="Email" autoComplete="email" />
          <TextField
            id="password"
            name="password"
            type="password"
            label="Password"
            autoComplete={isNew ? "new-password" : "current-password"}
          />
          {problem && <Problem>{problem}</Problem>}
          <Button type="submit" disabled={isBusy}>
            {title}
          </Button>
        </form>
        <p>
          {isNew ? "Have an account? " : "New here? "}
          <Link href={other} replace className="font-semibold underline underline-offset-4">
            {isNew ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </div>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 0 0-9.82 6.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
