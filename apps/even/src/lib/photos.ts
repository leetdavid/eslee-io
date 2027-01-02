/** The most photos one expense can have. */
export const MAX_PHOTOS = 5;

/**
 * The most bytes of a photo and of its small copy. Together they stay under the 4.5 MB
 * that Vercel lets into a function.
 */
export const MAX_PHOTO_BYTES = 4_000_000;
export const MAX_TILE_BYTES = 200_000;

/** What the form says about a photo that did not reach Even. The photo stays on the form. */
export const DID_NOT_UPLOAD = "That photo did not upload. Try again or remove it.";

/** Where the browser reads a photo, or the small copy that a tile shows. */
export const photoUrl = (id: string, size: "full" | "tile" = "full") =>
  `/api/photos/${id}${size === "tile" ? "?size=tile" : ""}`;
