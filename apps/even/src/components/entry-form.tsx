"use client";

import { Check } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { AmountField, tidyAmount } from "@/components/amount-field";
import { DeleteEntry } from "@/components/delete-entry";
import { BottomBar } from "@/components/frame";
import { formPhotos, PhotosField } from "@/components/photos";
import { DateField, SelectField } from "@/components/pickers";
import { Button, Problem, TextArea, TextField } from "@/components/ui";
import { useAfterSave } from "@/components/use-after-save";
import { CATEGORIES, CATEGORY_NAMES, type Category, guessCategory } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { today } from "@/lib/dates";
import { newId } from "@/lib/id";
import { formatAmount, formatMoney, formatPercent, parseAmount, parsePercent } from "@/lib/money";
import { nameOf } from "@/lib/names";
import { NO_AMOUNT, type Payer, type Share, type Split, SplitError, sharesOf } from "@/lib/split";
import type { RouterOutputs } from "@/server/router";
import { api, problemOf } from "@/trpc/react";

type FormGroup = RouterOutputs["group"]["forms"][number];
type Entry = RouterOutputs["entry"]["read"];
type Mode = Split["mode"];
/** What was typed next to each person, by their id. */
type Typed = Record<string, string>;

const SEVERAL = "several";
const MODES: { value: Mode; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "percent", label: "By percent" },
  { value: "exact", label: "By exact amounts" },
];

/** Adds an expense to one of your groups, or changes one. */
export function EntryForm(props: {
  groups: FormGroup[];
  groupId: string;
  entry?: Entry;
  /** False where Even has no place to keep photos. */
  takesPhotos: boolean;
}) {
  const { groups, entry, takesPhotos } = props;
  const [groupId, setGroupId] = useState(props.groupId);
  const group = groups.find((one) => one.id === groupId) ?? groups[0];
  if (!group) throw new Error("There is no group to add to");

  // Somebody who was taken out stays in the expenses they were already in.
  const inEntry = new Set(entry?.shares.map((share) => share.memberId));
  const people = group.people.filter((person) => !person.isRemoved || inEntry.has(person.id));
  const you = people.find((person) => person.isYou)?.id ?? "";

  const [start] = useState(() => startingValues(entry, people));
  const [chosenCurrency, setChosenCurrency] = useState(entry?.currency);
  const currency = chosenCurrency ?? group.currency;
  const [amountText, setAmountText] = useState(start.amount);
  const [title, setTitle] = useState(entry?.title ?? "");
  const [payer, setPayer] = useState(start.payer);
  const [paidText, setPaidText] = useState(start.paid);
  const [mode, setMode] = useState<Mode>(entry?.split ?? "equal");
  const [left, setLeft] = useState(start.left);
  const [percents, setPercents] = useState(start.percents);
  const [exacts, setExacts] = useState(start.exacts);
  const [date, setDate] = useState(entry?.date ?? "");
  const [chosenCategory, setChosenCategory] = useState<Category | undefined>(entry?.category);
  const category = chosenCategory ?? guessCategory(title);
  const [note, setNote] = useState(entry?.note ?? "");
  const [photos, setPhotos] = useState(() => formPhotos(entry));
  const [wasSent, setWasSent] = useState(false);
  const [id] = useState(() => entry?.id ?? newId());
  const amountRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  // Only the browser knows what day it is for the person, so it fills this in.
  useEffect(() => setDate((day) => day || today()), []);

  const { goTo, isLeaving } = useAfterSave();
  const back = entry ? `/app/${group.id}/e/${entry.id}` : `/app/${group.id}`;
  const add = api.entry.add.useMutation({ onSuccess: () => goTo(back) });
  const change = api.entry.change.useMutation({ onSuccess: () => goTo(back) });
  const save = entry ? change : add;
  const isConflict = change.error?.data?.code === "CONFLICT";
  // An expense is saved with photos that have reached Even, so it waits for the last one.
  const isBusy = save.isPending || save.isSuccess || isLeaving || photos.some((photo) => !photo.id);

  const parsed = parseAmount(amountText, currency);
  const amount = "amount" in parsed ? parsed.amount : 0;
  const payers = readPayers();
  const split = readSplit();
  const result = divide();
  const shareOf = new Map(result.shares.map((share) => [share.memberId, share]));

  function readPayers(): Payer[] {
    if (payer !== SEVERAL) return [{ id: payer || you, amount }];
    return people.flatMap(({ id }) => {
      const typed = parseAmount(paidText[id] ?? "", currency);
      return "amount" in typed ? [{ id, amount: typed.amount }] : [];
    });
  }

  function readSplit(): Split {
    if (mode === "equal")
      return { mode, people: people.filter(({ id }) => !left.includes(id)).map(({ id }) => id) };
    if (mode === "percent")
      return {
        mode,
        people: people.flatMap(({ id }) => {
          const percent = parsePercent(percents[id] ?? "");
          return percent ? [{ id, percent }] : [];
        }),
      };
    return {
      mode,
      people: people.flatMap(({ id }) => {
        const typed = parseAmount(exacts[id] ?? "", currency);
        return "amount" in typed ? [{ id, amount: typed.amount }] : [];
      }),
    };
  }

  /** The same sums the server does, shown while somebody types. */
  function divide(): { shares: Share[]; payers?: string; split?: string } {
    const everyone = people.map(({ id }) => id);
    const unreadable = (typed: Typed, read: (text: string) => boolean) =>
      people.find(({ id }) => (typed[id] ?? "").trim() !== "" && !read(typed[id] ?? ""));
    const isAmount = (text: string) => {
      const typed = parseAmount(text, currency);
      return "amount" in typed || /^[0.,\s]+$/.test(text);
    };
    if (payer === SEVERAL) {
      const person = unreadable(paidText, isAmount);
      if (person) return { shares: [], payers: `Check the amount for ${nameOf(person)}.` };
    }
    const person =
      mode === "exact"
        ? unreadable(exacts, isAmount)
        : mode === "percent" && unreadable(percents, (text) => parsePercent(text) !== null);
    if (person) return { shares: [], split: `Check the share for ${nameOf(person)}.` };

    const problems: { payers?: string; split?: string } = {};
    let shares: Share[] = [];
    // An amount that is typed but cannot be read has a better reason than "enter it".
    const amountProblem = "problem" in parsed && amountText.trim() !== "" ? parsed.problem : null;
    const attempt = (withPayers: Payer[]) => {
      try {
        shares = sharesOf({ amount, currency, payers: withPayers, split, everyone });
      } catch (error) {
        if (!(error instanceof SplitError)) throw error;
        problems[error.field] = (error.message === NO_AMOUNT && amountProblem) || error.message;
      }
    };
    attempt(payers);
    // Payers that do not add up yet should not hide everybody's share.
    if (problems.payers) attempt([{ id: payers[0]?.id ?? you, amount }]);
    return { shares, ...problems };
  }

  function changeGroup(next: string) {
    setGroupId(next);
    setPayer("");
    setPaidText({});
    setLeft([]);
    setPercents({});
    setExacts({});
  }

  function submit() {
    setWasSent(true);
    if ("problem" in parsed) {
      amountRef.current?.focus();
      return;
    }
    if (!title.trim()) {
      document.getElementById(titleId)?.focus();
      return;
    }
    if (result.payers || result.split || !date) return;
    const input = {
      kind: "expense" as const,
      title,
      amount,
      currency,
      date,
      category,
      note,
      payers,
      split,
      // A form with no place for photos says nothing about them, so the expense keeps its own.
      ...(takesPhotos && { photos: photos.flatMap(({ id }) => (id ? [id] : [])) }),
    };
    if (entry) change.mutate({ groupId, entryId: id, version: entry.version, entry: input });
    else add.mutate({ groupId, entryId: id, entry: input });
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!isBusy) submit();
      }}
      className="flex flex-1 flex-col gap-5 pt-1.5 lg:grid lg:flex-none lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-x-14"
    >
      <div className="flex flex-col gap-5">
        <AmountField
          ref={amountRef}
          autoFocus={!entry}
          currency={currency}
          onCurrency={setChosenCurrency}
          text={amountText}
          onText={setAmountText}
          problem={wasSent && "problem" in parsed ? parsed.problem : null}
        />
        <TextField
          id={titleId}
          label="What for"
          placeholder="Dinner"
          autoComplete="off"
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          problem={wasSent && !title.trim() ? "Say what it was for." : null}
        />
      </div>

      <div className="flex flex-col gap-5 lg:row-span-2">
        <div>
          <SelectField
            id="paid-by"
            label="Paid by"
            value={payer || you}
            onChange={setPayer}
            options={[
              ...people.map((person) => ({ value: person.id, label: nameOf(person) })),
              ...(people.length > 1 ? [{ value: SEVERAL, label: "Several people" }] : []),
            ]}
          />
          {payer === SEVERAL && (
            <Rows label="What each person paid" problem={result.payers} isWrong={wasSent}>
              {people.map((person) => (
                <PersonInput
                  key={person.id}
                  name={nameOf(person)}
                  label={`${nameOf(person)} paid`}
                  text={paidText[person.id] ?? ""}
                  onText={(text) => setPaidText({ ...paidText, [person.id]: text })}
                  tidy={(text) => tidyAmount(text, currency)}
                />
              ))}
            </Rows>
          )}
        </div>
        <div>
          <SelectField
            id="split"
            label="Split"
            value={mode}
            onChange={(value) => setMode(value as Mode)}
            options={MODES}
          />
          <Rows
            label="Shares"
            problem={result.split}
            isWrong={wasSent}
            // An equal split always adds up, so it needs no line for what is missing.
            isQuiet={mode === "equal"}
          >
            {people.map((person) => {
              const owed = shareOf.get(person.id)?.owed ?? 0;
              if (mode === "equal")
                return (
                  <PersonCheck
                    key={person.id}
                    name={nameOf(person)}
                    isOn={!left.includes(person.id)}
                    onChange={(isOn) =>
                      setLeft(isOn ? left.filter((id) => id !== person.id) : [...left, person.id])
                    }
                    value={formatMoney(owed, currency)}
                  />
                );
              const typed = mode === "percent" ? percents : exacts;
              const setTyped = mode === "percent" ? setPercents : setExacts;
              return (
                <PersonInput
                  key={person.id}
                  name={nameOf(person)}
                  label={`Share for ${nameOf(person)}`}
                  note={mode === "percent" && owed > 0 ? formatMoney(owed, currency) : undefined}
                  unit={mode === "percent" ? "%" : undefined}
                  text={typed[person.id] ?? ""}
                  onText={(text) => setTyped({ ...typed, [person.id]: text })}
                  tidy={mode === "percent" ? undefined : (text) => tidyAmount(text, currency)}
                />
              );
            })}
          </Rows>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-5">
        <div className="grid grid-cols-2 gap-3">
          <DateField
            id="date"
            label="Date"
            value={date}
            onChange={setDate}
            problem={wasSent && !date ? "Choose a date." : null}
          />
          <SelectField
            id="category"
            label="Category"
            value={category}
            onChange={(value) => setChosenCategory(value as Category)}
            options={CATEGORIES.map((one) => ({ value: one, label: CATEGORY_NAMES[one] }))}
          />
        </div>
        {!entry && groups.length > 1 && (
          <SelectField
            id="group"
            label="Group"
            value={groupId}
            onChange={changeGroup}
            options={groups.map((one) => ({ value: one.id, label: one.name }))}
          />
        )}
        <TextArea
          id="note"
          label="Note"
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {takesPhotos && <PhotosField groupId={groupId} photos={photos} onPhotos={setPhotos} />}
        {entry && (
          <div className="lg:hidden">
            <DeleteEntry groupId={group.id} entry={entry} />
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
                  {entry ? "Save changes" : "Add expense"}
                </Button>
              )}
              {entry && (
                <div className="hidden lg:block">
                  <DeleteEntry groupId={group.id} entry={entry} />
                </div>
              )}
            </div>
          </div>
        </BottomBar>
      </div>
    </form>
  );
}

/** Turns a saved expense back into what somebody would have typed. */
function startingValues(entry: Entry | undefined, people: { id: string }[]) {
  const shares = entry?.shares ?? [];
  const payers = shares.filter((share) => share.paid !== null);
  const typed = (read: (share: Share) => string | null): Typed =>
    Object.fromEntries(
      shares.flatMap((share) => {
        const text = read(share);
        return text === null ? [] : [[share.memberId, text]];
      }),
    );
  const money = (amount: number | null) =>
    entry && amount !== null ? formatAmount(amount, entry.currency) : null;
  return {
    amount: money(entry?.amount ?? null) ?? "",
    payer: payers.length > 1 ? SEVERAL : (payers[0]?.memberId ?? ""),
    paid: payers.length > 1 ? typed((share) => money(share.paid)) : {},
    left: entry
      ? people
          .map(({ id }) => id)
          .filter((id) => !shares.some((share) => share.memberId === id && share.owed !== null))
      : [],
    percents: typed((share) => (share.percent === null ? null : formatPercent(share.percent))),
    exacts: entry?.split === "exact" ? typed((share) => money(share.owed)) : {},
  };
}

/** A list of people under a select, and a line that says what does not add up yet. */
function Rows(props: {
  label: string;
  problem?: string;
  isWrong: boolean;
  isQuiet?: boolean;
  children: ReactNode;
}) {
  const { label, problem, isWrong, isQuiet, children } = props;
  return (
    // A fieldset grows to fit its longest word unless told otherwise.
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      {children}
      {(!isQuiet || (problem && isWrong)) && (
        // The line keeps its height, so the form does not jump when the sums work out.
        <p
          aria-live="polite"
          className={cn("min-h-10 pt-2 text-sm", isWrong ? "text-owe" : "text-muted")}
        >
          {problem}
        </p>
      )}
    </fieldset>
  );
}

const row = "flex min-h-13 items-center gap-3 border-line border-b";
const personName = "min-w-0 py-1.5 leading-[1.3] [overflow-wrap:anywhere]";

export function PersonCheck(props: {
  name: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  value: string;
}) {
  const { name, isOn, onChange, value } = props;
  return (
    <label className={cn(row, "cursor-pointer")}>
      <span className="grid size-[22px] flex-none place-items-center">
        <input
          type="checkbox"
          checked={isOn}
          onChange={(event) => onChange(event.target.checked)}
          className="peer col-start-1 row-start-1 size-full appearance-none rounded-md border border-edge bg-panel checked:border-ink checked:bg-ink"
        />
        <Check
          aria-hidden="true"
          strokeWidth={3}
          className="pointer-events-none col-start-1 row-start-1 hidden size-[15px] text-ground peer-checked:block"
        />
      </span>
      <span className={cn(personName, "flex-1")}>{name}</span>
      <span className={cn("whitespace-nowrap tabular-nums", !isOn && "text-muted")}>{value}</span>
    </label>
  );
}

function PersonInput(props: {
  name: string;
  label: string;
  note?: string;
  unit?: string;
  text: string;
  onText: (text: string) => void;
  tidy?: (text: string) => string;
}) {
  const { name, label, note, unit, text, onText, tidy } = props;
  return (
    <div className={row}>
      <span className={personName} aria-hidden="true">
        {name}
      </span>
      <span className="flex-1 whitespace-nowrap text-muted text-sm tabular-nums">{note}</span>
      <span className="flex h-10 w-28 flex-none items-center rounded-[10px] border border-edge bg-panel px-3 tabular-nums has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink has-[:focus-visible]:outline-offset-2 sm:w-36">
        <input
          aria-label={label}
          inputMode="decimal"
          autoComplete="off"
          maxLength={24}
          value={text}
          onChange={(event) => onText(event.target.value)}
          onBlur={() => tidy && onText(tidy(text))}
          className="w-full min-w-0 bg-transparent text-right outline-none"
        />
        {unit && (
          <span aria-hidden="true" className="pl-1">
            {unit}
          </span>
        )}
      </span>
    </div>
  );
}
