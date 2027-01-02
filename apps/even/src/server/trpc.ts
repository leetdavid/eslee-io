import "server-only";

import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError, z } from "zod";
import type { Database } from "@/server/database";
import { findMembership, notAdmin } from "@/server/members";
import type { PhotoStore } from "@/server/photo-store";
import type { SessionUser } from "@/server/session";

/** `store` is null where there is no place to keep photos, and then Even has none. */
export type Context = { db: Database; user: SessionUser | null; store: PhotoStore | null };

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return { ...shape, message: messageFor(error) };
  },
});

/** Every message may be shown to a person, so an unexpected error says nothing about its cause. */
function messageFor(error: TRPCError): string {
  if (error.cause instanceof ZodError) return error.cause.issues[0]?.message ?? "Check the form.";
  if (error.code === "INTERNAL_SERVER_ERROR") return "Something went wrong. Try again.";
  return error.message;
}

export const createRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  return next({ ctx: { user: ctx.user } });
});

/**
 * For anything inside a group. Somebody who is not in it gets the same answer as for
 * a group that does not exist.
 */
export const memberProcedure = protectedProcedure
  .input(z.object({ groupId: z.uuid() }))
  .use(async ({ ctx, input, next }) => {
    const me = await findMembership(ctx.db, input.groupId, ctx.user.id);
    if (!me) throw new TRPCError({ code: "NOT_FOUND", message: "You cannot open this group." });
    return next({ ctx: { me } });
  });

export const adminProcedure = memberProcedure.use(({ ctx, next }) => {
  if (!ctx.me.isAdmin) throw notAdmin();
  return next();
});
