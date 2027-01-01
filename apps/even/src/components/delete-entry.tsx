"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Problem } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { api, problemOf } from "@/trpc/react";

/** Deletes an entry at once, because it can be undone right after and from the group's settings. */
export function DeleteEntry(props: {
  groupId: string;
  entry: { id: string; kind: "expense" | "payment" };
}) {
  const { groupId, entry } = props;
  const what = entry.kind === "payment" ? "payment" : "expense";
  const ids = { groupId, entryId: entry.id };
  const router = useRouter();
  const { goTo, isLeaving } = useAfterSave();
  const { client } = api.useUtils();
  const remove = api.entry.delete.useMutation({
    onSuccess() {
      goTo(`/app/${groupId}`);
      toast(`The ${what} is deleted.`, {
        action: {
          label: "Undo",
          onClick: () => {
            // This runs after the form is gone, so it talks to the API itself.
            client.entry.restore
              .mutate(ids)
              .then(() => router.refresh())
              .catch((error) => toast(problemOf(error)));
          },
        },
      });
    },
  });
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        tone="danger"
        disabled={remove.isPending || remove.isSuccess || isLeaving}
        onClick={() => remove.mutate(ids)}
      >
        Delete {what}
      </Button>
      {remove.error && <Problem>{problemOf(remove.error)}</Problem>}
    </div>
  );
}
