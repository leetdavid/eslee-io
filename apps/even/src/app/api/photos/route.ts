import { z } from "zod";
import { DID_NOT_UPLOAD, MAX_PHOTO_BYTES, MAX_TILE_BYTES } from "@/lib/photos";
import { getDatabase } from "@/server/database";
import { findMembership } from "@/server/members";
import { photoStore } from "@/server/photo-store";
import { addPhoto, PhotoError } from "@/server/photos";
import { isFromHere } from "@/server/same-origin";
import { userFrom } from "@/server/session";

export const runtime = "nodejs";

/** Both files, and the few bytes a form puts around them. */
const MAX_BODY = MAX_PHOTO_BYTES + MAX_TILE_BYTES + 10_000;

/** The form shows the message to the person who picked the photo. */
const refuse = (status: number, message: string) => Response.json({ message }, { status });

/** Takes one photo from the expense form: the photo, its small copy, and the group. */
export async function POST(request: Request) {
  const store = photoStore();
  if (!store) return refuse(404, "Even keeps no photos here.");
  if (!isFromHere(request)) return new Response("Forbidden", { status: 403 });
  const user = await userFrom(request.headers);
  if (!user) return refuse(401, "Sign in first.");
  // The length is checked before a byte is read, so a request has to say it.
  const length = request.headers.get("content-length");
  if (length === null) return refuse(411, DID_NOT_UPLOAD);
  if (Number(length) > MAX_BODY) return refuse(413, "That photo is too big.");

  const form = await request.formData().catch(() => null);
  const groupId = z.uuid().safeParse(form?.get("groupId"));
  const photo = form?.get("photo");
  const tile = form?.get("tile");
  if (!groupId.success || !(photo instanceof Blob) || !(tile instanceof Blob))
    return refuse(400, "That file is not a photo.");
  const db = await getDatabase();
  const me = await findMembership(db, groupId.data, user.id);
  if (!me) return refuse(404, "You cannot open this group.");
  try {
    const bytes = async (file: Blob) => new Uint8Array(await file.arrayBuffer());
    return Response.json({
      id: await addPhoto(db, store, me, await bytes(photo), await bytes(tile)),
    });
  } catch (error) {
    if (error instanceof PhotoError) return refuse(400, error.message);
    throw error;
  }
}
