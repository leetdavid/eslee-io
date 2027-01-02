import { z } from "zod";
import { CATEGORIES } from "@/lib/categories";
import { isCurrency } from "@/lib/currencies";
import { isDay } from "@/lib/dates";
import { MAX_AMOUNT } from "@/lib/money";
import { MAX_PHOTOS } from "@/lib/photos";

// What the browser sends. The server works out every share itself.

const name = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is missing.`)
    .max(max, `${label} can be ${max} characters at most.`);

/** The most characters in a person's name. */
export const MAX_NAME = 60;

export const groupName = name("The group name", 60);
export const personName = name("The name", MAX_NAME);
export const currency = z.string().refine(isCurrency, "Choose a currency.");

const amount = z
  .int()
  .min(1, "Enter an amount above zero.")
  .max(MAX_AMOUNT, "That amount is too large.");
const date = z.string().refine(isDay, "Choose a date.");
const note = z.string().trim().max(1000, "The note can be 1000 characters at most.");
const person = z.uuid();

const expense = z.object({
  kind: z.literal("expense"),
  title: name("What it was for", 120),
  amount,
  currency,
  date,
  category: z.enum(CATEGORIES),
  note,
  payers: z.array(z.object({ id: person, amount })).max(200),
  // Every photo the expense has once it is saved, by id. A form that was open before Even had
  // photos sends none, and then an expense keeps the photos it has.
  photos: z
    .array(z.uuid())
    .max(MAX_PHOTOS, `An expense can have ${MAX_PHOTOS} photos at most.`)
    .optional(),
  split: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("equal"), people: z.array(person).max(200) }),
    z.object({
      mode: z.literal("percent"),
      people: z.array(z.object({ id: person, percent: z.int().min(1).max(10_000) })).max(200),
    }),
    z.object({
      mode: z.literal("exact"),
      people: z.array(z.object({ id: person, amount })).max(200),
    }),
  ]),
});

const payment = z.object({
  kind: z.literal("payment"),
  amount,
  currency,
  date,
  note,
  from: person,
  to: person,
  photos: z.array(z.uuid()).max(0, "A payment has no photos.").optional(),
});

export const entryInput = z
  .discriminatedUnion("kind", [expense, payment])
  .refine((entry) => entry.kind !== "payment" || entry.from !== entry.to, {
    message: "Choose two different people.",
  });

export type EntryInput = z.infer<typeof entryInput>;
