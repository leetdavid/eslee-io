"use client";

import { useState } from "react";
import { LocalTime } from "@/components/local-time";
import { Button, Problem, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { changeText } from "@/lib/changes-text";
import { cn } from "@/lib/cn";
import { nameOf } from "@/lib/names";
import type { RouterOutputs } from "@/server/router";
import { api, problemOf } from "@/trpc/react";

type Entry = RouterOutputs["entry"]["read"];
type Person = RouterOutputs["people"]["list"]["people"][number];

/** Comments and changes in one list, oldest first. */
export function Activity(props: {
  items: Entry["activity"];
  people: Person[];
  kind: Entry["kind"];
}) {
  const { items, people, kind } = props;
  return (
    <ol className="flex flex-col gap-5 py-4">
      {items.map((item) => {
        const person = people.find((one) => one.id === item.memberId);
        return (
          <li key={item.id}>
            <p
              className={cn(
                "whitespace-pre-wrap [overflow-wrap:anywhere]",
                item.kind === "change" && "text-muted",
              )}
            >
              <span className="font-semibold">{person && nameOf(person)}</span>{" "}
              {item.kind === "comment"
                ? item.body
                : item.action === "changed"
                  ? `${changeText(item.detail)}.`
                  : `${item.action} this ${kind}.`}
            </p>
            <p className="mt-0.5 text-muted text-sm">
              <LocalTime at={item.at} />
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function CommentForm({ groupId, entryId }: { groupId: string; entryId: string }) {
  const [body, setBody] = useState("");
  const { reload, isLeaving } = useAfterSave();
  const post = api.entry.comment.useMutation({
    onSuccess() {
      setBody("");
      reload();
    },
  });
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (body.trim()) post.mutate({ groupId, entryId, body });
      }}
    >
      <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
        <TextField
          id="comment"
          label="Comment"
          autoComplete="off"
          maxLength={1000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <Button type="submit" tone="quiet" disabled={post.isPending || isLeaving}>
          Post
        </Button>
      </div>
      {post.error && (
        <div className="mt-2">
          <Problem>{problemOf(post.error)}</Problem>
        </div>
      )}
    </form>
  );
}
