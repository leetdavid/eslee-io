/** The longest side of a photo Even keeps, and of the small copy a tile shows, in pixels. */
const PHOTO_SIDE = 2000;
const TILE_SIDE = 480;

/**
 * A photo as Even keeps it, made in the browser: a JPEG no longer than 2000 pixels, and
 * a small copy for tiles. Both are drawn again from the pixels alone, so what a phone
 * writes into a photo, such as where it was taken, stays behind. Rejects when the
 * browser cannot open the file.
 */
export async function shrinkPhoto(file: Blob): Promise<{ photo: Blob; tile: Blob }> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    return {
      photo: await jpegOf(picture, PHOTO_SIDE, 0.85),
      tile: await jpegOf(picture, TILE_SIDE, 0.8),
    };
  } finally {
    picture.close();
  }
}

function jpegOf(picture: ImageBitmap, side: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, side / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw a photo");
  // A JPEG has no see-through parts, and they would turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The photo could not be drawn"))),
      "image/jpeg",
      quality,
    ),
  );
}
