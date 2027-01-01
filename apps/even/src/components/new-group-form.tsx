"use client";

import { useState } from "react";
import { CurrencyOptions } from "@/components/amount-field";
import { BottomBar } from "@/components/frame";
import { Button, Heading, Problem, SelectField, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { api, problemOf } from "@/trpc/react";

export function NewGroupForm() {
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [person, setPerson] = useState("");
  const [wasSent, setWasSent] = useState(false);
  const { goTo, isLeaving } = useAfterSave();
  const create = api.group.create.useMutation({
    // The next step is sending the link.
    onSuccess: ({ id }) => goTo(`/app/${id}/people`),
  });
  const isBusy = create.isPending || create.isSuccess || isLeaving;

  function withPerson(): string[] {
    const typed = person.trim();
    return typed && !people.some((one) => one.toLowerCase() === typed.toLowerCase())
      ? [...people, typed]
      : people;
  }

  function addPerson() {
    setPeople(withPerson());
    setPerson("");
  }

  return (
    <form
      noValidate
      className="flex flex-1 flex-col gap-5 pt-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        setWasSent(true);
        if (isBusy || !name.trim() || !currency) return;
        // A name still in the box was meant to be added.
        create.mutate({ name, currency, people: withPerson() });
      }}
    >
      <TextField
        id="name"
        label="Name"
        placeholder="Seoul trip"
        autoComplete="off"
        autoFocus
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
        problem={wasSent && !name.trim() ? "Give the group a name." : null}
      />
      <SelectField
        id="currency"
        label="Usual currency"
        value={currency}
        onChange={(event) => setCurrency(event.target.value)}
        problem={wasSent && !currency ? "Choose a currency." : null}
      >
        <option value="" disabled>
          Choose a currency
        </option>
        <CurrencyOptions />
      </SelectField>
      <section>
        <Heading className="mt-3">People</Heading>
        <ul>
          <li className="flex min-h-13 items-center border-line border-b">You</li>
          {people.map((one) => (
            <li
              key={one}
              className="flex min-h-13 items-center justify-between gap-3 border-line border-b"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">{one}</span>
              <button
                type="button"
                aria-label={`Remove ${one}`}
                onClick={() => setPeople(people.filter((other) => other !== one))}
                className="min-h-11 flex-none"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div>
        <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
          <TextField
            id="person"
            label="Add someone by name"
            autoComplete="off"
            maxLength={60}
            value={person}
            onChange={(event) => setPerson(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !person.trim()) return;
              event.preventDefault();
              addPerson();
            }}
          />
          <Button tone="quiet" onClick={addPerson}>
            Add
          </Button>
        </div>
        <p className="mt-3 text-muted text-sm">
          They do not need an account yet. You get a link to send them next.
        </p>
      </div>
      <BottomBar className="lg:static lg:mt-0 lg:p-0">
        <div className="flex flex-col gap-3">
          {create.error && <Problem>{problemOf(create.error)}</Problem>}
          <Button type="submit" disabled={isBusy} className="w-full lg:w-auto lg:self-start">
            Create group
          </Button>
        </div>
      </BottomBar>
    </form>
  );
}
