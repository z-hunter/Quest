// The same PNG may feed several shifted Quads. Keep the decoded bitmap only
// for their synchronous 1:1 copies, never for downsampling or future renders.
const MAX_BYTES = 24 * 1024 * 1024;
const MAX_JOBS = 4;
let reservedBytes = 0;
type Copy = (bitmap: ImageBitmap) => void;
const pending = new Map<HTMLImageElement, Copy[]>();

export function prepareShiftedBitmap(image: HTMLImageElement, blob: Blob, copy: Copy): void {
  if (typeof createImageBitmap !== 'function') return;
  const copies = pending.get(image);
  if (copies) {
    copies.push(copy);
    return;
  }
  const bytes = image.naturalWidth * image.naturalHeight * 4;
  if (!bytes || pending.size >= MAX_JOBS || reservedBytes + bytes > MAX_BYTES) return;

  const consumers = [copy];
  pending.set(image, consumers);
  reservedBytes += bytes;
  void (async () => {
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(blob);
      if (bitmap.width !== image.naturalWidth || bitmap.height !== image.naturalHeight) return;
      for (const consume of consumers) consume(bitmap);
    } catch {
      // The regular render path builds any missing canvas from the HTML image.
    } finally {
      pending.delete(image);
      reservedBytes -= bytes;
      bitmap?.close();
    }
  })();
}
