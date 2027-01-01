"use client";

import { useEffect, useState } from "react";
import { AmountField } from "@/components/amount-field";
import { DeleteEntry } from "@/components/delete-entry";
import { BottomBar } from "@/components/frame";
import { Button, Problem, SelectField, TextArea, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { today } from "@/lib/dates";
import { newId } from "@/lib/id";
import { formatAmount, parseAmount } from "@/lib/money";
import { nameIn, nameOf } from "@/lib/names";
import type { RouterOutputs } from "@/server/router";
import { api, problemOf } from "@/trpc/react";

type Entry = RouterOutputs["entry"]["read"];
type Person = RouterOutputs["group"]["read"]["people"][number];
export type Payment = { from: string; to: string; currency: string; amount: number | null };

/** Records a payment somebody already made, or changes one. */
export function PaymentForm(props: {
  groupId: string;
  people: Person[];
  start: Payment;
  entry?: Entry;
}) {
  const { groupId, people, start, entry } = props;
  const [currency, setCurrency] = useState(start.currency);
  const [amountText, setAmountText] = useState(
    start.amount === null ? "" : formatAmount(start.amount, start.currency),
  );
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [date, setDate] = useState(entry?.date ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [wasSent, setWasSent] = useState(false);
  const [id] = useState(() => entry?.id ?? newId());

  // Only the browser knows what day it is for the person, so it fills this in.
  useEffect(() => setDate((day) => day || today()), []);

  const { goTo, isLeaving } = useAfterSave();
  const back = entry ? `/app/${groupId}/e/${entry.id}` : `/app/${groupId}`;
  const add = api.entry.add.useMutation({ onSuccess: () => goTo(back) });
  const change = api.entry.change.useMutation({ onSuccess: () => goTo(back) });
  const save = entry ? change : add;
  const isConflict = change.error?.data?.code === "CONFLICT";
  const isBusy = save.isPending || save.isSuccess || isLeaving;

  const parsed = parseAmount(amountText, currency);
  const payer = people.find((person) => person.id === from);
  const payee = people.find((person) => person.id === to);
  const samePerson = from === to ? "Choose two different people." : null;

  function submit() {
    setWasSent(true);
    if ("problem" in parsed || samePerson || !date) return;
    const input = {
      kind: "payment" as const,
      amount: parsed.amount,
      currency,
      date,
      note,
      from,
      to,
    };
    if (entry) change.mutate({ groupId, entryId: id, version: entry.version, entry: input });
    else add.mutate({ groupId, entryId: id, entry: input });
  }

  const options = people.map((person) => (
    <option key={person.id} value={person.id}>
      {nameOf(person)}
    </option>
  ));

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!isBusy) submit();
      }}
      className="flex flex-1 flex-col gap-5 pt-1.5"
    >
      <AmountField
        autoFocus={start.amount === null}
        currency={currency}
        onCurrency={setCurrency}
        text={amountText}
        onText={setAmountText}
        problem={wasSent && "problem" in parsed ? parsed.problem : null}
      />
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          id="from"
          label="From"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        >
          {options}
        </SelectField>
        <SelectField
          id="to"
          label="To"
          value={to}
          onChange={(event) => setTo(event.target.value)}
          problem={wasSent ? samePerson : null}
        >
          {options}
        </SelectField>
      </div>
      <TextField
        id="date"
        label="Date"
        type="date"
        value={date}
        onChange={(event) => setDate(event.target.value)}
        problem={wasSent && !date ? "Choose a date." : null}
      />
      <TextArea
        id="note"
        label="Note"
        maxLength={1000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      {!entry && (
        <p className="text-muted">
          Even does not move money.{" "}
          {payer?.isYou && payee && payee !== payer
            ? `Pay ${nameIn(payee)} first, then record it here.`
            : "Record a payment once it has been made."}
        </p>
      )}
      {entry && (
        <div className="lg:hidden">
          <DeleteEntry groupId={groupId} entry={entry} />
        </div>
      )}
      <BottomBar className="lg:static lg:mt-0 lg:p-0">
        <div className="flex flex-col gap-3">
          {save.error && <Problem>{problemOf(save.error)}</Problem>}
          <div className="flex flex-wrap gap-3">
            {isConflict ? (
              <Button className="w-full lg:w-auto" onClick={() => window.location.reload()}>
                Open the new version
              </Button>
            ) : (
              <Button type="submit" disabled={isBusy} className="w-full lg:w-auto">
                {entry ? "Save changes" : "Record payment"}
              </Button>
            )}
            {entry && (
              <div className="hidden lg:block">
                <DeleteEntry groupId={groupId} entry={entry} />
              </div>
            )}
          </div>
        </div>
      </BottomBar>
    </form>
  );
}
