import { z } from "zod";
import { getDatabase } from "@/server/database";
import { photoStore } from "@/server/photo-store";
import { readPhoto } from "@/server/photos";
import { userFrom } from "@/server/session";

export const runtime = "nodejs";

type Props = { params: Promise<{ photoId: string }> };

/**
 * A photo, or its small copy with `?size=tile`, for somebody in its group. Everybody else
 * gets the same answer as for a photo that does not exist.
 */
export async function GET(request: Request, { params }: Props) {
  const { photoId } = await params;
  const size = new URL(request.url).searchParams.get("size") === "tile" ? "tile" : "full";
  const file = await fileFor(request, photoId, size);
  if (!file)
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(file, {
    headers: {
      "Content-Type": "image/jpeg",
      // A photo never changes, and only the browsers of its group may keep a copy.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      // Whatever the bytes are, a browser that opens them runs nothing.
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

async function fileFor(request: Request, photoId: string, size: "full" | "tile") {
  const store = photoStore();
  if (!store || !z.uuid().safeParse(photoId).success) return null;
  const user = await userFrom(request.headers);
  return user && readPhoto(await getDatabase(), store, user.id, photoId, size);
}
