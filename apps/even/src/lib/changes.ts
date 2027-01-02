import type { Category } from "@/lib/categories";

/** One thing an edit changed. Long or compound fields only say that they changed. */
export type FieldChange =
  | { field: "title"; from: string; to: string }
  | { field: "date"; from: string; to: string }
  | { field: "category"; from: Category; to: Category }
  | {
      field: "amount";
      from: { amount: number; currency: string };
      to: { amount: number; currency: string };
    }
  | { field: "note" }
  | { field: "payers" }
  | { field: "split" }
  | { field: "photos"; added: number; removed: number };
