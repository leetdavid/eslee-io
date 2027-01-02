import { CATEGORY_NAMES } from "@/lib/categories";
import type { FieldChange } from "@/lib/changes";
import { formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { listOf } from "@/lib/names";

/** "changed the amount from ₩580,000 to ₩612,000 and the note", to follow somebody's name. */
export function changeText(changes: FieldChange[]): string {
  const fields: string[] = [];
  const photos: string[] = [];
  for (const change of changes) {
    if (change.field !== "photos") fields.push(describe(change));
    else {
      if (change.added > 0) photos.push(`added ${count(change.added)}`);
      if (change.removed > 0) photos.push(`removed ${count(change.removed)}`);
    }
  }
  return listOf([...(fields.length > 0 ? [`changed ${listOf(fields)}`] : []), ...photos]);
}

const count = (photos: number) => (photos === 1 ? "a photo" : `${photos} photos`);

function describe(change: Exclude<FieldChange, { field: "photos" }>): string {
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
