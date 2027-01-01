"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, Heading, Problem, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { cn } from "@/lib/cn";
import { nameOf } from "@/lib/names";
import type { RouterOutputs } from "@/server/router";
import { api, problemOf } from "@/trpc/react";

type Person = RouterOutputs["people"]["list"]["people"][number];

const line = "flex min-h-13 w-full items-center gap-3 text-left";

/** Everyone in the group. An admin opens a row to change what somebody can do. */
export function PeopleList(props: { groupId: string; people: Person[]; isAdmin: boolean }) {
  const { groupId, people, isAdmin } = props;
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const { reload, isLeaving } = useAfterSave();
  const done = { onSuccess: reload };
  const add = api.people.add.useMutation({
    onSuccess() {
      setName("");
      reload();
    },
  });
  const restore = api.people.return.useMutation(done);
  const here = people.filter((person) => !person.isRemoved);
  const gone = people.filter((person) => person.isRemoved);

  return (
    <>
      <ul>
        {here.map((person) => {
          const isOpen = openId === person.id;
          const details = (
            <>
              <span className="min-w-0 [overflow-wrap:anywhere]">{nameOf(person)}</span>
              <span className="flex-1 whitespace-nowrap text-muted text-sm">
                {person.isAdmin ? "Admin" : !person.hasJoined && "Not joined yet"}
              </span>
            </>
          );
          return (
            <li key={person.id} className="border-line border-b">
              {isAdmin && !person.isYou ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : person.id)}
                  className={line}
                >
                  {details}
                  <span>{isOpen ? "Close" : "Manage"}</span>
                </button>
              ) : (
                <div className={line}>{details}</div>
              )}
              {isOpen && (
                <ManagePerson groupId={groupId} person={person} onDone={() => setOpenId(null)} />
              )}
            </li>
          );
        })}
      </ul>

      <form
        noValidate
        className="mt-5 grid grid-cols-[1fr_auto] items-end gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) add.mutate({ groupId, name });
        }}
      >
        <TextField
          id="person"
          label="Add someone by name"
          autoComplete="off"
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" tone="quiet" disabled={add.isPending || isLeaving}>
          Add
        </Button>
      </form>
      {add.error && (
        <div className="mt-2">
          <Problem>{problemOf(add.error)}</Problem>
        </div>
      )}

      {gone.length > 0 && (
        <section aria-labelledby="removed" className="mt-9">
          <Heading id="removed" className="mb-1">
            Removed
          </Heading>
          <ul>
            {gone.map((person) => (
              <li key={person.id} className={cn(line, "justify-between border-line border-b")}>
                <span className="min-w-0 [overflow-wrap:anywhere]">{person.name}</span>
                {isAdmin && (
                  <button
                    type="button"
                    aria-label={`Add ${person.name} back`}
                    disabled={restore.isPending || isLeaving}
                    onClick={() => restore.mutate({ groupId, memberId: person.id })}
                    className="min-h-11 flex-none"
                  >
                    Add back
                  </button>
                )}
              </li>
            ))}
          </ul>
          {restore.error && <Problem>{problemOf(restore.error)}</Problem>}
        </section>
      )}
    </>
  );
}

function ManagePerson(props: { groupId: string; person: Person; onDone: () => void }) {
  const { groupId, person, onDone } = props;
  const { reload, isLeaving } = useAfterSave();
  const done = {
    onSuccess() {
      reload();
      onDone();
    },
  };
  const setAdmin = api.people.setAdmin.useMutation(done);
  const remove = api.people.remove.useMutation(done);
  const ids = { groupId, memberId: person.id };
  const isBusy = setAdmin.isPending || remove.isPending || isLeaving;
  return (
    <div className="flex flex-col gap-3 pt-1 pb-4.5">
      <div className="flex flex-wrap gap-2.5">
        {person.hasJoined && (
          <Button
            tone="quiet"
            disabled={isBusy}
            onClick={() => setAdmin.mutate({ ...ids, isAdmin: !person.isAdmin })}
          >
            {person.isAdmin ? "Remove as admin" : "Make admin"}
          </Button>
        )}
        <ConfirmButton
          label="Remove"
          question={`Remove ${person.name}?`}
          text={
            person.hasJoined
              ? "They can no longer open the group, and the invite link changes. Their expenses and balance stay."
              : "Their expenses and balance stay."
          }
          isPending={isBusy}
          problem={remove.error && problemOf(remove.error)}
          onConfirm={() => remove.mutate(ids)}
          trigger={(open) => (
            <Button tone="danger" disabled={isBusy} onClick={open}>
              Remove from group
            </Button>
          )}
        />
      </div>
      {setAdmin.error && <Problem>{problemOf(setAdmin.error)}</Problem>}
    </div>
  );
}
