import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { getDatabase } from "@/server/database";
import { photoStore } from "@/server/photo-store";
import { appRouter } from "@/server/router";
import { isFromHere } from "@/server/same-origin";
import { userFrom } from "@/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handler(request: Request) {
  if (!isFromHere(request)) return new Response("Forbidden", { status: 403 });
  if (request.method === "POST") {
    if (!request.headers.get("content-type")?.includes("application/json"))
      return new Response("Use JSON", { status: 415 });
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > 64_000)
      return new Response("Payload is too large", { status: 413 });
    request = new Request(request.url, { method: "POST", headers: request.headers, body });
  }
  const response = await fetchRequestHandler({
    endpoint: "/api/trpc",
    req: request,
    router: appRouter,
    createContext: async () => ({
      db: await getDatabase(),
      user: await userFrom(request.headers),
      store: photoStore(),
    }),
    onError({ error, path }) {
      if (error.code === "INTERNAL_SERVER_ERROR") console.error(`Even failed at ${path}`, error);
    },
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export { handler as GET, handler as POST };
