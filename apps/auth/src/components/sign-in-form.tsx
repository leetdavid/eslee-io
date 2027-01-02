"use client";

import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { type FormEvent, useState } from "react";
import { Button, Field, Lead, Problem, Strong, TextButton, Title } from "@/components/ui";

// It sends along the app's request from the address of this page. The server answers a sign-in
// with the way back to the app, and the browser goes there.
const auth = createAuthClient({ plugins: [emailOTPClient(), oauthProviderClient()] });

type Answer = { error: { code?: string; error?: string; status: number } | null };

/** What is wrong with the thing somebody typed. */
const MISTAKES: Record<string, string> = {
  INVALID_EMAIL: "Check the email address.",
  INVALID_OTP: "That code is not right. Check it and try again.",
  OTP_EXPIRED: "That code is too old. Send a new one.",
  TOO_MANY_ATTEMPTS: "That was not right too many times. Send a new code.",
};

const PROBLEMS: Record<string, string> = {
  EMAIL_NOT_SENT: "The email did not go out. Try again in a few minutes.",
  NO_MORE_CODES: "We cannot send more codes today. Use Google, or try again tomorrow.",
};

export function SignInForm(props: {
  app?: string;
  hasGoogle: boolean;
  hasEmail: boolean;
  failed: boolean;
}) {
  const { app = "eslee.io", hasGoogle, hasEmail, failed } = props;
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "sent" | "have code">("email");
  const [isBack, setIsBack] = useState(false);
  const [note, setNote] = useState("");
  const [mistake, setMistake] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [googleFailed, setGoogleFailed] = useState(failed);
  const [isBusy, setIsBusy] = useState(false);

  function clear() {
    setMistake(null);
    setProblem(null);
    setNote("");
  }

  /** Runs one step, and says whether it worked. Anything else ends as a message on the page. */
  async function run(step: () => Promise<Answer>) {
    clear();
    setGoogleFailed(false);
    setIsBusy(true);
    const { error } = await step().catch((): Answer => ({ error: { status: 0 } }));
    if (!error) return true;
    // The app's request works for 10 minutes. After that, only the app can make a new one.
    if (error.error === "invalid_signature") window.location.assign("/problem");
    else setIsBusy(false);
    const code = error.code ?? "";
    if (MISTAKES[code]) setMistake(MISTAKES[code]);
    else if (PROBLEMS[code]) setProblem(PROBLEMS[code]);
    else if (error.status === 429) setProblem("Too many tries. Wait some minutes, then try again.");
    else setProblem("That did not work. Check your connection and try again.");
    return false;
  }

  const sendCode = () =>
    run(() => auth.emailOtp.sendVerificationOtp({ email: email.trim(), type: "sign-in" }));

  async function askForCode(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    if (!email.trim()) return setMistake("Enter your email.");
    if (!(await sendCode())) return;
    setIsBusy(false);
    setStep("sent");
  }

  /** For a code from before this page was loaded again, or from the last email of the day. */
  function haveCode() {
    clear();
    if (!email.trim()) return setMistake("Enter your email.");
    setStep("have code");
  }

  async function sendAgain() {
    if (!(await sendCode())) return;
    setIsBusy(false);
    setStep("sent");
    setNote("Sent again. Look in your spam folder too.");
  }

  async function enterCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    const otp = String(new FormData(event.currentTarget).get("code")).replace(/\D/g, "");
    if (otp.length !== 6) return setMistake("Enter the six digits from the email.");
    let isLeaving = false;
    const isIn = await run(async () => {
      const answer = await auth.signIn.emailOtp({ email: email.trim(), otp });
      isLeaving = Boolean(answer.data && "url" in answer.data);
      return answer;
    });
    if (isIn && !isLeaving) window.location.assign("/");
  }

  if (step !== "email")
    return (
      <>
        {step === "sent" ? (
          <>
            <Title>Check your email</Title>
            <Lead>
              We sent six digits to <Strong>{email.trim()}</Strong>. They work for 10 minutes.
            </Lead>
          </>
        ) : (
          <>
            <Title>Enter your code</Title>
            <Lead>
              It is in the last email to <Strong>{email.trim()}</Strong>, and works for 10 minutes.
            </Lead>
          </>
        )}
        <form noValidate onSubmit={enterCode} className="mt-8 flex flex-col gap-5">
          <Field
            id="code"
            name="code"
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            problem={mistake}
            className="h-16 font-semibold text-[28px] tabular-nums tracking-[0.28em]"
          />
          {problem && <Problem>{problem}</Problem>}
          <Button type="submit" disabled={isBusy}>
            Sign in to {app}
          </Button>
        </form>
        <div className="mt-2 flex gap-6">
          <TextButton disabled={isBusy} onClick={sendAgain}>
            Send it again
          </TextButton>
          <TextButton
            disabled={isBusy}
            onClick={() => {
              clear();
              setIsBack(true);
              setStep("email");
            }}
          >
            Use another email
          </TextButton>
        </div>
        <p role="status" className="mt-2 text-muted text-sm">
          {note}
        </p>
      </>
    );

  return (
    <>
      <Title>Sign in to {app}</Title>
      <div className="mt-8 flex flex-col gap-5">
        {googleFailed && <Problem>Google did not sign you in. Try again.</Problem>}
        {hasGoogle && (
          <Button
            tone="outline"
            disabled={isBusy}
            onClick={() =>
              run(() =>
                auth.signIn.social({
                  provider: "google",
                  callbackURL: "/",
                  // Back to this page, with the app's request still in the address.
                  errorCallbackURL: `/sign-in${window.location.search}`,
                }),
              )
            }
          >
            <GoogleLogo />
            Continue with Google
          </Button>
        )}
        {hasGoogle && hasEmail && <p className="text-muted text-sm">Or get a code by email</p>}
        {hasEmail ? (
          <form noValidate onSubmit={askForCode} className="flex flex-col gap-5">
            <Field
              id="email"
              name="email"
              type="email"
              label="Email"
              autoComplete="email"
              autoFocus={isBack}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              problem={mistake}
            />
            {problem && <Problem>{problem}</Problem>}
            <Button type="submit" disabled={isBusy}>
              Email me a code
            </Button>
            <TextButton disabled={isBusy} onClick={haveCode}>
              I have a code
            </TextButton>
          </form>
        ) : (
          problem && <Problem>{problem}</Problem>
        )}
        <p className="mt-3 text-muted text-sm">
          New here? This also makes your account. The same account works in every app on eslee.io.
        </p>
      </div>
    </>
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
