"use client";

import { Button, Problem } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { api, problemOf } from "@/trpc/react";

export function RestoreEntry(props: {
  groupId: string;
  entryId: string;
  what: "expense" | "payment";
}) {
  const { groupId, entryId, what } = props;
  const { reload, isLeaving } = useAfterSave();
  const restore = api.entry.restore.useMutation({ onSuccess: reload });
  return (
    <>
      <Button
        disabled={restore.isPending || isLeaving}
        onClick={() => restore.mutate({ groupId, entryId })}
      >
        Restore {what}
      </Button>
      {restore.error && <Problem>{problemOf(restore.error)}</Problem>}
    </>
  );
}
