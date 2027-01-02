/** The most photos one expense can have. */
export const MAX_PHOTOS = 5;

/**
 * The most bytes of a photo and of its small copy. Together they stay under the 4.5 MB
 * that Vercel lets into a function.
 */
export const MAX_PHOTO_BYTES = 4_000_000;
export const MAX_TILE_BYTES = 200_000;

/** Where the browser reads a photo, or the small copy that a tile shows. */
export const photoUrl = (id: string, size: "full" | "tile" = "full") =>
  `/api/photos/${id}${size === "tile" ? "?size=tile" : ""}`;
