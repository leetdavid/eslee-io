import { describe, expect, it } from "vitest";
import { changeText } from "@/lib/changes-text";

describe("changeText", () => {
  it("says what changed, from what, to what", () => {
    expect(
      changeText([
        {
          field: "amount",
          from: { amount: 580000, currency: "KRW" },
          to: { amount: 612000, currency: "KRW" },
        },
      ]),
    ).toBe("changed the amount from ₩580,000 to ₩612,000");
    expect(
      changeText([
        { field: "title", from: "Dinner", to: "Lunch" },
        { field: "date", from: "2026-12-14", to: "2026-12-15" },
        { field: "category", from: "food", to: "groceries" },
        { field: "note" },
        { field: "payers" },
        { field: "split" },
      ]),
    ).toBe(
      'changed the title from "Dinner" to "Lunch", the date from 14 Dec to 15 Dec, the category from Food to Groceries, the note, who paid and the split',
    );
  });
});
