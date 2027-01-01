"use client";

import { useState } from "react";
import { BottomBar } from "@/components/frame";
import { Button, Heading, Problem } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { api, problemOf } from "@/trpc/react";

/** Takes a name somebody already added, with its balance, or joins as somebody new. */
export function JoinForm(props: {
  token: string;
  free: { id: string; name: string }[];
  yourName: string;
}) {
  const { token, free, yourName } = props;
  const same = free.find(({ name }) =>
    yourName
      .toLowerCase()
      .split(" ")
      .includes(name.toLowerCase().split(" ")[0] ?? ""),
  );
  const [chosen, setChosen] = useState<string | null>(same?.id ?? null);
  const { goTo, reload, isLeaving } = useAfterSave();
  const join = api.invite.accept.useMutation({
    onSuccess: ({ groupId }) => goTo(`/app/${groupId}`),
    // Somebody else may have taken the name, so show which ones are left.
    onError: () => {
      setChosen(null);
      reload();
    },
  });
  const isBusy = join.isPending || join.isSuccess || isLeaving;
  const name = free.find(({ id }) => id === chosen)?.name ?? yourName;
  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        join.mutate({ token, memberId: chosen });
      }}
    >
      {free.length > 0 && (
        <fieldset>
          <legend>
            <Heading className="mb-1.5">Which one are you?</Heading>
          </legend>
          {free.map((person) => (
            <Choice
              key={person.id}
              label={person.name}
              isOn={chosen === person.id}
              onChoose={() => setChosen(person.id)}
            />
          ))}
          <Choice
            label={`Someone else, add me as ${yourName}`}
            isOn={chosen === null}
            onChoose={() => setChosen(null)}
          />
        </fieldset>
      )}
      <BottomBar className="lg:static lg:mt-0 lg:pt-5.5 lg:pb-0">
        <div className="flex flex-col gap-3">
          {join.error && <Problem>{problemOf(join.error)}</Problem>}
          <Button type="submit" disabled={isBusy} className="w-full">
            <span className="truncate">Join as {name}</span>
          </Button>
        </div>
      </BottomBar>
    </form>
  );
}

function Choice(props: { label: string; isOn: boolean; onChoose: () => void }) {
  const { label, isOn, onChoose } = props;
  return (
    <label className="flex min-h-13 cursor-pointer items-center gap-3 border-line border-b py-2.5">
      <input
        type="radio"
        name="person"
        checked={isOn}
        onChange={onChoose}
        className="size-[22px] flex-none appearance-none rounded-full border border-edge bg-panel checked:border-7 checked:border-ink"
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
    </label>
  );
}
