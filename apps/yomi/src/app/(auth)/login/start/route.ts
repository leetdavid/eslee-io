import { startSignIn } from "@eslee/auth";
import { auth, FAILED } from "@/server/auth";

export const dynamic = "force-dynamic";

/** Sends people to auth.eslee.io to sign in, and to their clips after it. */
export const GET = () => startSignIn(auth, { next: "/clips", failed: FAILED });
