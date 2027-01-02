import { z } from "zod";
import { getDatabase } from "@/server/database";
import { photoStore } from "@/server/photo-store";
import { canSeePhoto, fileOf } from "@/server/photos";
import { userFrom } from "@/server/session";

export const runtime = "nodejs";

type Props = { params: Promise<{ photoId: string }> };

const missing = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * A photo, or its small copy with `?size=tile`, for somebody in its group. Everybody else
 * gets the same answer as for a photo that does not exist.
 */
export async function GET(request: Request, { params }: Props) {
  const { photoId } = await params;
  const store = photoStore();
  if (!store || !z.uuid().safeParse(photoId).success) return missing();
  const user = await userFrom(request.headers);
  if (!user || !(await canSeePhoto(await getDatabase(), user.id, photoId))) return missing();

  const size = new URL(request.url).searchParams.get("size") === "tile" ? "tile" : "full";
  const name = fileOf(photoId, size);
  // A browser keeps its copy but asks each time if it may still show it. So a copy is no
  // use to somebody who has signed out or left the group, and nobody loads a photo twice.
  const kept = { "Cache-Control": "private, no-cache", ETag: `"${name}"` };
  if (request.headers.get("if-none-match") === kept.ETag)
    return new Response(null, { status: 304, headers: kept });
  const file = await store.get(name);
  if (!file) return missing();
  return new Response(file, {
    headers: {
      ...kept,
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      // Whatever the bytes are, a browser that opens them runs nothing.
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
