export const CATEGORIES = [
  "food",
  "groceries",
  "transport",
  "stay",
  "home",
  "fun",
  "shopping",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_NAMES: Record<Category, string> = {
  food: "Food",
  groceries: "Groceries",
  transport: "Transport",
  stay: "Stay",
  home: "Home",
  fun: "Fun",
  shopping: "Shopping",
  other: "Other",
};

const WORDS: Record<Exclude<Category, "other">, string> = {
  groceries: "groceries grocery supermarket vegetables fruit milk eggs costco wellcome parknshop",
  food: "food dinner lunch breakfast brunch restaurant cafe coffee tea drinks drink bar beer wine pizza ramen sushi noodles hotpot bbq snack snacks dessert takeaway meal bakery boba",
  transport:
    "taxi uber grab bus train metro mtr subway ferry flight flights plane airport petrol gas fuel parking toll tram transport car rental bike scooter arex",
  stay: "hotel hostel airbnb hanok villa apartment room rooms cabin campsite resort guesthouse",
  home: "rent electricity water internet wifi broadband cleaning cleaner furniture repair repairs bill bills utilities laundry",
  fun: "tickets ticket museum movie movies cinema concert show game games karaoke tour palace zoo ski surf hike party bowling spa",
  shopping:
    "shopping clothes shoes umbrella umbrellas gift gifts present presents souvenir souvenirs pharmacy",
};

const byWord = new Map(
  Object.entries(WORDS).flatMap(([category, words]) =>
    words.split(" ").map((word) => [word, category as Category] as const),
  ),
);

/** A first guess from the title, which the person can change. */
export function guessCategory(title: string): Category {
  for (const word of title.toLowerCase().split(/[^\p{L}]+/u)) {
    const category = byWord.get(word);
    if (category) return category;
  }
  return "other";
}

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}
