"use client";

import { useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { cn } from "@/lib/cn";
import { api, problemOf } from "@/trpc/react";

const never = () => () => {};

export function InviteLink(props: {
  groupId: string;
  groupName: string;
  url: string;
  isAdmin: boolean;
}) {
  const { groupId, groupName, url, isAdmin } = props;
  const field = useRef<HTMLDivElement>(null);
  const canShare = useSyncExternalStore(
    never,
    () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches,
    () => false,
  );
  const { reload, isLeaving } = useAfterSave();
  const replace = api.people.replaceInvite.useMutation({
    onSuccess() {
      toast("The old link no longer works.");
      reload();
    },
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Browsers keep the clipboard from pages on plain http, but not this older way.
      field.current?.querySelector("input")?.select();
      if (!document.execCommand("copy")) return toast("Press and hold the link to copy it.");
    }
    toast("Link copied.");
  }

  return (
    <div className="pt-1.5">
      <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end lg:gap-2.5">
        <div ref={field}>
          <TextField
            id="invite"
            label="Invite link"
            readOnly
            value={url.replace(/^https?:\/\//, "")}
            onFocus={(event) => event.target.select()}
            className="text-ellipsis"
          />
        </div>
        <div className={cn("grid gap-3", canShare && "grid-cols-2")}>
          {canShare && (
            <Button
              // Closing the share sheet rejects, which is not a problem to report.
              onClick={() => navigator.share({ title: groupName, url }).catch(() => null)}
            >
              Share link
            </Button>
          )}
          <Button tone={canShare ? "quiet" : "primary"} onClick={copy}>
            Copy link
          </Button>
        </div>
      </div>
      <div className="mt-3 text-muted text-sm">
        Anyone with this link can join and see every expense.{" "}
        {isAdmin && (
          <ConfirmButton
            label="Replace link"
            question="Replace the invite link?"
            text="The old link stops working. Everyone who has joined stays in the group."
            isPending={replace.isPending || isLeaving}
            problem={replace.error && problemOf(replace.error)}
            onConfirm={() => replace.mutate({ groupId })}
            trigger={(open) => (
              <button
                type="button"
                onClick={open}
                className="py-1 text-ink underline underline-offset-3"
              >
                Replace link
              </button>
            )}
          />
        )}
      </div>
    </div>
  );
}
