"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CurrencyOptions } from "@/components/amount-field";
import { ConfirmButton } from "@/components/confirm-button";
import { EntryRow } from "@/components/entry-row";
import { Button, Heading, Problem, SelectField, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { formatDay, today } from "@/lib/dates";
import { nameIn, paidText } from "@/lib/names";
import type { RouterOutputs } from "@/server/router";
import { api, problemOf } from "@/trpc/react";

type Settings = RouterOutputs["group"]["settings"];

export function GroupForm(props: { groupId: string; name: string; currency: string }) {
  const { groupId } = props;
  const [name, setName] = useState(props.name);
  const [currency, setCurrency] = useState(props.currency);
  const { reload, isLeaving } = useAfterSave();
  const change = api.group.change.useMutation({
    onSuccess() {
      toast("The changes are saved.");
      reload();
    },
  });
  return (
    <form
      noValidate
      className="flex flex-col gap-4.5 pt-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        change.mutate({ groupId, name, currency });
      }}
    >
      <TextField
        id="name"
        label="Name"
        autoComplete="off"
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <SelectField
        id="currency"
        label="Usual currency"
        value={currency}
        onChange={(event) => setCurrency(event.target.value)}
      >
        <CurrencyOptions />
      </SelectField>
      {change.error && <Problem>{problemOf(change.error)}</Problem>}
      <Button type="submit" disabled={change.isPending || isLeaving} className="self-start">
        Save changes
      </Button>
    </form>
  );
}

export function DeletedList(props: {
  groupId: string;
  deleted: Settings["deleted"];
  people: Settings["people"];
}) {
  const { groupId, deleted, people } = props;
  const { reload, isLeaving } = useAfterSave();
  const restore = api.entry.restore.useMutation({
    onSuccess() {
      toast("It is back in the group.");
      reload();
    },
  });
  const find = (id: string | null | undefined) => people.find((person) => person.id === id);
  return (
    <section aria-labelledby="deleted" className="mt-10">
      <Heading id="deleted">Deleted</Heading>
      <ul>
        {deleted.map((entry) => {
          const from = find(entry.shares.find((share) => share.paid !== null)?.memberId);
          const to = find(entry.shares.find((share) => share.owed !== null)?.memberId);
          const by = find(entry.deletedBy);
          return (
            <li key={entry.id}>
              <button
                type="button"
                disabled={restore.isPending || isLeaving}
                onClick={() => restore.mutate({ groupId, entryId: entry.id })}
                className="w-full"
              >
                <EntryRow
                  icon={entry.kind === "payment" ? "payment" : entry.category}
                  title={entry.kind === "payment" && from && to ? paidText(from, to) : entry.title}
                  amount={entry.amount}
                  currency={entry.currency}
                  meta={`Deleted by ${by ? nameIn(by) : "somebody"} on ${formatDay(today(entry.deletedAt))}`}
                  side={<span className="text-ink">Restore</span>}
                />
              </button>
            </li>
          );
        })}
      </ul>
      {restore.error && <Problem>{problemOf(restore.error)}</Problem>}
    </section>
  );
}

export function LeaveOrDelete(props: {
  groupId: string;
  name: string;
  canLeave: boolean;
  canDelete: boolean;
}) {
  const { groupId, name, canLeave, canDelete } = props;
  const { goTo, isLeaving } = useAfterSave();
  const done = { onSuccess: () => goTo("/app") };
  const leave = api.group.leave.useMutation(done);
  const remove = api.group.delete.useMutation(done);
  const isBusy =
    leave.isPending || leave.isSuccess || remove.isPending || remove.isSuccess || isLeaving;
  return (
    <div className="mt-8 flex flex-col items-start gap-3 lg:flex-row">
      {canLeave && (
        <ConfirmButton
          label="Leave group"
          question={`Leave ${name}?`}
          text="Your expenses and balance stay in the group. To open it again, you need an invite link."
          isPending={isBusy}
          problem={leave.error && problemOf(leave.error)}
          onConfirm={() => leave.mutate({ groupId })}
          trigger={(open) => (
            <Button tone="quiet" onClick={open}>
              Leave group
            </Button>
          )}
        />
      )}
      {canDelete && (
        <ConfirmButton
          label="Delete group"
          question={`Delete ${name}?`}
          text="Every expense and balance in it is deleted for everyone. This cannot be undone."
          isPending={isBusy}
          problem={remove.error && problemOf(remove.error)}
          onConfirm={() => remove.mutate({ groupId })}
          trigger={(open) => (
            <Button tone="danger" onClick={open}>
              Delete group
            </Button>
          )}
        />
      )}
    </div>
  );
}
