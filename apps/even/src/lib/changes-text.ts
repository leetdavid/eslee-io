import { CATEGORY_NAMES } from "@/lib/categories";
import type { FieldChange } from "@/lib/changes";
import { formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { listOf } from "@/lib/names";

/** "changed the amount from ₩580,000 to ₩612,000 and the note", to follow somebody's name. */
export function changeText(changes: FieldChange[]): string {
  return `changed ${listOf(changes.map(describe))}`;
}

function describe(change: FieldChange): string {
  switch (change.field) {
    case "title":
      return `the title from "${change.from}" to "${change.to}"`;
    case "amount":
      return `the amount from ${formatMoney(change.from.amount, change.from.currency)} to ${formatMoney(change.to.amount, change.to.currency)}`;
    case "date":
      return `the date from ${formatDay(change.from)} to ${formatDay(change.to)}`;
    case "category":
      return `the category from ${CATEGORY_NAMES[change.from]} to ${CATEGORY_NAMES[change.to]}`;
    case "note":
      return "the note";
    case "payers":
      return "who paid";
    case "split":
      return "the split";
  }
}
