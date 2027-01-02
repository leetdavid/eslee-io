import "server-only";

import { TRPCError } from "@trpc/server";
import { notFound } from "next/navigation";
import { getDatabase } from "@/server/database";
import { photoStore } from "@/server/photo-store";
import { createCaller } from "@/server/router";
import { currentUser } from "@/server/session";

/** The same API the browser calls, with the same access checks, for server components. */
export const api = createCaller(async () => ({
  db: await getDatabase(),
  user: await currentUser(),
  store: photoStore(),
}));

/** Shows the "You cannot open this" page for a missing thing, or for an address that is not one. */
export async function orNotFound<T>(result: Promise<T>): Promise<T> {
  try {
    return await result;
  } catch (error) {
    if (error instanceof TRPCError && ["NOT_FOUND", "BAD_REQUEST"].includes(error.code)) notFound();
    throw error;
  }
}
