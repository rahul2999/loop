// Bound reads of untrusted tags. A cached cover must not rely on the lifetime
// of its source File, especially after a folder is disconnected.
export const maxPicture = 16 * 1024 * 1024;
export const artworkVersion = 1;

function mime(b: Uint8Array) {
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71)
    return "image/png";
  if (b[0] === 71 && b[1] === 73 && b[2] === 70 && b[3] === 56)
    return "image/gif";
  if (
    b[0] === 82 &&
    b[1] === 73 &&
    b[2] === 70 &&
    b[3] === 70 &&
    String.fromCharCode(...b.subarray(8, 12)) === "WEBP"
  )
    return "image/webp";
}
export function picture(bytes: Uint8Array<ArrayBuffer>) {
  if (!bytes.length || bytes.length > maxPicture) return null;
  const type = mime(bytes);
  return type ? new Blob([bytes], { type }) : null;
}
export async function detached(blob: Blob) {
  if (!blob?.size || blob.size > maxPicture) return null;
  return picture(new Uint8Array(await blob.arrayBuffer()));
}

// Decode one large image at a time during import. Keep the original in the
// audio file and use a smaller, independent cover for the library and player.
export async function compact(blob: Blob) {
  if (
    !blob ||
    blob.size < 256 * 1024 ||
    !globalThis.createImageBitmap ||
    !globalThis.document
  )
    return blob;
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && blob.size < 512 * 1024) return blob;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const type = blob.type === "image/jpeg" ? "image/jpeg" : "image/png";
    const reduced = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, 0.9),
    );
    if (reduced?.size && reduced.size < blob.size) return reduced;
  } catch {
    /* Keep the original bytes if this browser cannot resize them. */
  } finally {
    bitmap?.close();
  }
  return blob;
}
