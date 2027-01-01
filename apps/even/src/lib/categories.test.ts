import { describe, expect, it } from "vitest";
import { guessCategory } from "@/lib/categories";

describe("guessCategory", () => {
  it.each([
    ["Dinner at Gwangjang market", "food"],
    ["AREX train to the city", "transport"],
    ["Hanok in Bukchon, 3 nights with breakfast", "stay"],
    ["Palace tickets", "fun"],
    ["Umbrellas", "shopping"],
    ["Electricity, November", "home"],
    ["Théo", "other"],
    ["", "other"],
  ])("files %s under %s", (title, category) => {
    expect(guessCategory(title)).toBe(category);
  });
});
