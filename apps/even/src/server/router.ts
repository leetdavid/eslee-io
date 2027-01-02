import "server-only";

import type { inferRouterOutputs } from "@trpc/server";
import { z } from "zod";
import { currency, entryInput, groupName, personName } from "@/lib/entry-input";
import { addComment, addEntry, changeEntry, readEntry, setDeleted } from "@/server/entries";
import {
  changeGroup,
  createGroup,
  deleteGroup,
  listGroups,
  readForms,
  readGroup,
  readPeople,
  readSettings,
} from "@/server/groups";
import {
  addPerson,
  deleteAccount,
  joinGroup,
  leaveGroup,
  readInvite,
  removePerson,
  renameAccount,
  replaceInvite,
  returnPerson,
  setAdmin,
} from "@/server/members";
import {
  adminProcedure,
  createCallerFactory,
  createRouter,
  memberProcedure,
  protectedProcedure,
  publicProcedure,
} from "@/server/trpc";

const aPerson = z.object({ memberId: z.uuid() });
const anEntry = z.object({ entryId: z.uuid() });
const token = z.string().min(1).max(64);

const groupRouter = createRouter({
  list: protectedProcedure.query(({ ctx }) => listGroups(ctx.db, ctx.user.id)),
  forms: protectedProcedure.query(({ ctx }) => readForms(ctx.db, ctx.user.id)),
  create: protectedProcedure
    .input(z.object({ name: groupName, currency, people: z.array(personName).max(100) }))
    .mutation(({ ctx, input }) => createGroup(ctx.db, ctx.user, input)),

  read: memberProcedure
    .input(z.object({ count: z.int().min(1).max(5000) }))
    .query(({ ctx, input }) => readGroup(ctx.db, ctx.me, input.count)),
  settings: memberProcedure.query(({ ctx }) => readSettings(ctx.db, ctx.me)),
  change: memberProcedure
    .input(z.object({ name: groupName, currency }))
    .mutation(({ ctx, input }) =>
      changeGroup(ctx.db, ctx.me.groupId, { name: input.name, currency: input.currency }),
    ),
  leave: memberProcedure.mutation(({ ctx }) => leaveGroup(ctx.db, ctx.me)),
  delete: adminProcedure.mutation(({ ctx }) => deleteGroup(ctx.db, ctx.store, ctx.me)),
});

const peopleRouter = createRouter({
  list: memberProcedure.query(({ ctx }) => readPeople(ctx.db, ctx.me)),
  add: memberProcedure
    .input(z.object({ name: personName }))
    .mutation(({ ctx, input }) => addPerson(ctx.db, ctx.me.groupId, input.name)),
  remove: adminProcedure
    .input(aPerson)
    .mutation(({ ctx, input }) => removePerson(ctx.db, ctx.me, input.memberId)),
  return: adminProcedure
    .input(aPerson)
    .mutation(({ ctx, input }) => returnPerson(ctx.db, ctx.me, input.memberId)),
  setAdmin: adminProcedure
    .input(aPerson.extend({ isAdmin: z.boolean() }))
    .mutation(({ ctx, input }) => setAdmin(ctx.db, ctx.me, input.memberId, input.isAdmin)),
  replaceInvite: adminProcedure.mutation(({ ctx }) => replaceInvite(ctx.db, ctx.me)),
});

const inviteRouter = createRouter({
  read: publicProcedure
    .input(z.object({ token }))
    .query(({ ctx, input }) => readInvite(ctx.db, input.token, ctx.user?.id ?? null)),
  accept: protectedProcedure
    .input(z.object({ token, memberId: z.uuid().nullable() }))
    .mutation(({ ctx, input }) => joinGroup(ctx.db, ctx.user, input.token, input.memberId)),
});

const entryRouter = createRouter({
  read: memberProcedure
    .input(anEntry)
    .query(({ ctx, input }) => readEntry(ctx.db, ctx.store, ctx.me, input.entryId)),
  add: memberProcedure
    .input(anEntry.extend({ entry: entryInput }))
    .mutation(({ ctx, input }) => addEntry(ctx.db, ctx.store, ctx.me, input.entryId, input.entry)),
  change: memberProcedure
    .input(anEntry.extend({ version: z.int(), entry: entryInput }))
    .mutation(({ ctx, input }) =>
      changeEntry(ctx.db, ctx.store, ctx.me, input.entryId, input.version, input.entry),
    ),
  delete: memberProcedure
    .input(anEntry)
    .mutation(({ ctx, input }) => setDeleted(ctx.db, ctx.me, input.entryId, true)),
  restore: memberProcedure
    .input(anEntry)
    .mutation(({ ctx, input }) => setDeleted(ctx.db, ctx.me, input.entryId, false)),
  comment: memberProcedure
    .input(
      anEntry.extend({
        body: z
          .string()
          .trim()
          .min(1, "Write a comment first.")
          .max(1000, "A comment can be 1000 characters at most."),
      }),
    )
    .mutation(({ ctx, input }) => addComment(ctx.db, ctx.me, input.entryId, input.body)),
});

const accountRouter = createRouter({
  rename: protectedProcedure
    .input(z.object({ name: personName }))
    .mutation(({ ctx, input }) => renameAccount(ctx.db, ctx.user.id, input.name)),
  delete: protectedProcedure.mutation(({ ctx }) => deleteAccount(ctx.db, ctx.store, ctx.user.id)),
});

export const appRouter = createRouter({
  group: groupRouter,
  people: peopleRouter,
  invite: inviteRouter,
  entry: entryRouter,
  account: accountRouter,
});

export type AppRouter = typeof appRouter;
export type RouterOutputs = inferRouterOutputs<AppRouter>;
export const createCaller = createCallerFactory(appRouter);
