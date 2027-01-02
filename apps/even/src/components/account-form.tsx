"use client";

import { createAuthClient } from "better-auth/react";
import { useTheme } from "next-themes";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { SelectField } from "@/components/pickers";
import { Button, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { api, problemOf } from "@/trpc/react";

const auth = createAuthClient();
const never = () => () => {};
const THEMES = [
  { value: "system", label: "Same as this device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

async function signOut() {
  await auth.signOut().catch(() => null);
  // A full load, so nothing rendered for this account is kept.
  window.location.assign("/");
}

export function AccountForm(props: { name: string; email: string }) {
  const [name, setName] = useState(props.name);
  const { theme, setTheme } = useTheme();
  const { reload, isLeaving } = useAfterSave();
  // The server does not know which theme this browser keeps.
  const isHere = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const rename = api.account.rename.useMutation({
    onSuccess() {
      toast("Your name is saved.");
      reload();
    },
  });
  const remove = api.account.delete.useMutation({ onSuccess: signOut });
  return (
    <div className="flex flex-col gap-10 pt-1.5">
      <form
        noValidate
        className="flex flex-col items-stretch gap-4.5"
        onSubmit={(event) => {
          event.preventDefault();
          rename.mutate({ name });
        }}
      >
        <TextField
          id="name"
          label="Your name in every group"
          autoComplete="name"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          problem={rename.error ? problemOf(rename.error) : null}
        />
        <Button type="submit" disabled={rename.isPending || isLeaving} className="self-start">
          Save name
        </Button>
      </form>
      <SelectField
        id="theme"
        label="Theme"
        value={(isHere && theme) || "system"}
        onChange={setTheme}
        options={THEMES}
      />
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted [overflow-wrap:anywhere]">Signed in as {props.email}</p>
        <Button tone="quiet" onClick={signOut}>
          Sign out
        </Button>
        <ConfirmButton
          label="Delete account"
          question="Delete your account?"
          text="Groups that only you can open are deleted. In the others your name, expenses and balance stay, so the sums still work. This cannot be undone."
          isPending={remove.isPending || remove.isSuccess}
          problem={remove.error && problemOf(remove.error)}
          onConfirm={() => remove.mutate()}
          trigger={(open) => (
            <Button tone="danger" onClick={open}>
              Delete account
            </Button>
          )}
        />
      </div>
    </div>
  );
}
