"use client";

import { createAuthClient } from "better-auth/react";
import { type ReactNode, useState } from "react";
import { Button, Lead, Problem, Strong, Title } from "@/components/ui";

const auth = createAuthClient();

export function Account({ email, children }: { email: string; children: ReactNode }) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasKept, setHasKept] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function leave(step: () => Promise<{ error: unknown }>) {
    setHasFailed(false);
    setIsBusy(true);
    const { error } = await step().catch((error) => ({ error }));
    if (!error) return window.location.assign("/sign-in");
    setIsBusy(false);
    setHasFailed(true);
  }

  const problem = hasFailed && (
    <div className="mt-5">
      <Problem>That did not work. Check your connection and try again.</Problem>
    </div>
  );

  if (isDeleting)
    return (
      <>
        <Title isNew>Delete your account?</Title>
        <Lead>
          This removes <Strong>{email}</Strong> from auth.eslee.io. What you made in the apps stays
          there. In Even, you can delete that on its own account page.
        </Lead>
        <div className="mt-7 flex gap-3">
          <Button tone="danger" disabled={isBusy} onClick={() => leave(() => auth.deleteUser())}>
            Delete account
          </Button>
          <Button
            tone="quiet"
            disabled={isBusy}
            onClick={() => {
              setHasFailed(false);
              setHasKept(true);
              setIsDeleting(false);
            }}
          >
            Keep it
          </Button>
        </div>
        {problem}
      </>
    );

  return (
    <>
      <Title>Your account</Title>
      <Lead>
        Signed in as <Strong>{email}</Strong>
      </Lead>
      {children}
      <div className="mt-7 flex gap-3">
        <Button tone="quiet" disabled={isBusy} onClick={() => leave(() => auth.signOut())}>
          Sign out
        </Button>
        <Button
          tone="danger"
          disabled={isBusy}
          autoFocus={hasKept}
          onClick={() => {
            setHasFailed(false);
            setIsDeleting(true);
          }}
        >
          Delete account
        </Button>
      </div>
      {problem}
    </>
  );
}
