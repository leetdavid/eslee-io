import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

// Even owns an isolated database, which also holds its own copy of the auth
// tables. These tables are deliberately not part of the shared schema index.
// Amounts are whole minor units: cents for USD, won for KRW.

export const EvenGroup = pgTable("even_group", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  // The currency a new expense starts with. Entries carry their own.
  currency: char("currency", { length: 3 }).notNull(),
  // Whoever holds this can join, so it is a 128-bit random string.
  inviteToken: text("invite_token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** A person in one group. Somebody added by name has no account until they open the invite link. */
export const EvenMember = pgTable(
  "even_member",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => EvenGroup.id, { onDelete: "cascade" }),
    // Set only while this person can open the group.
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    isAdmin: boolean("is_admin").notNull().default(false),
    // The order people were added in, which also breaks ties when a split leaves units over.
    position: integer("position").generatedAlwaysAsIdentity(),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [
    unique("even_member_group_user").on(table.groupId, table.userId),
    index("even_member_user_idx").on(table.userId),
  ],
);

/** An expense, or a payment between two people. */
export const EvenEntry = pgTable(
  "even_entry",
  {
    // Chosen by the browser, so sending the same form twice adds one entry.
    id: uuid("id").primaryKey(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => EvenGroup.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["expense", "payment"] }).notNull(),
    title: text("title").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    category: text("category").notNull(),
    note: text("note").notNull().default(""),
    split: text("split", { enum: ["equal", "percent", "exact"] }).notNull(),
    // Goes up with every change; an edit must name the version it started from.
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("even_entry_group_idx").on(table.groupId, table.date, table.createdAt),
    check("even_entry_kind", sql`${table.kind} IN ('expense', 'payment')`),
    check("even_entry_split", sql`${table.split} IN ('equal', 'percent', 'exact')`),
    check("even_entry_amount", sql`${table.amount} > 0`),
  ],
);

/**
 * What one person paid towards an entry and what they owe for it. Over an entry,
 * both columns add up to its amount, so balances are one sum of paid minus owed.
 */
export const EvenShare = pgTable(
  "even_share",
  {
    entryId: uuid("entry_id")
      .notNull()
      .references(() => EvenEntry.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => EvenMember.id, { onDelete: "cascade" }),
    // Null when this person paid nothing.
    paid: bigint("paid", { mode: "number" }),
    // Null when this person is not in the split.
    owed: bigint("owed", { mode: "number" }),
    // Hundredths of a percent, kept so a percent split can be edited as it was typed.
    percent: integer("percent"),
  },
  (table) => [
    primaryKey({ columns: [table.entryId, table.memberId] }),
    index("even_share_member_idx").on(table.memberId),
    check("even_share_paid", sql`${table.paid} >= 0`),
    check("even_share_owed", sql`${table.owed} >= 0`),
    check("even_share_percent", sql`${table.percent} BETWEEN 0 AND 10000`),
  ],
);

export const EvenComment = pgTable(
  "even_comment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => EvenEntry.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => EvenMember.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("even_comment_entry_idx").on(table.entryId, table.createdAt)],
);

/** A photo on an expense. Its two files in the bucket are named after its id. */
export const EvenPhoto = pgTable(
  "even_photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The group it was added in, then the group of its expense.
    groupId: uuid("group_id")
      .notNull()
      .references(() => EvenGroup.id, { onDelete: "cascade" }),
    // Null from when somebody picks the photo until they save the expense.
    entryId: uuid("entry_id").references(() => EvenEntry.id, { onDelete: "cascade" }),
    // Who added it.
    memberId: uuid("member_id")
      .notNull()
      .references(() => EvenMember.id, { onDelete: "cascade" }),
    // Of the photo itself, without its small copy.
    bytes: integer("bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("even_photo_entry_idx").on(table.entryId),
    index("even_photo_group_idx").on(table.groupId),
    index("even_photo_member_idx").on(table.memberId),
  ],
);

/** Who added, changed, deleted or restored an entry. */
export const EvenChange = pgTable(
  "even_change",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => EvenEntry.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => EvenMember.id, { onDelete: "cascade" }),
    action: text("action", { enum: ["added", "changed", "deleted", "restored"] }).notNull(),
    // For a change: [{ field, from, to }], built and read by the app.
    detail: jsonb("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("even_change_entry_idx").on(table.entryId, table.createdAt),
    check(
      "even_change_action",
      sql`${table.action} IN ('added', 'changed', 'deleted', 'restored')`,
    ),
  ],
);

/** Sign-in attempts are counted here, because serverless functions share no memory. */
export const EvenRateLimit = pgTable("even_rate_limit", {
  // Better Auth's name for one address and one path.
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  // When the first of them arrived, in milliseconds.
  startedAt: bigint("started_at", { mode: "number" }).notNull(),
});
