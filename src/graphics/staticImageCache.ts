import { prepareShiftedBitmap } from './shiftedTextureBitmap';

type ImageCacheState = {
  source: string;
  generation: number;
  token: number | null;
  checked: boolean;
  onLoad: (event: Event) => void;
};

const states = new WeakMap<HTMLImageElement, ImageCacheState>();
const localQuadImages = new WeakMap<
  HTMLImageElement,
  { source: string; token: number; png?: Blob }
>();
const INITIAL_HEADER_BYTES = 4 * 1024;
const MAX_PNG_HEADER_BYTES = 256 * 1024;
let nextToken = 1;

function isStaticJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isStaticPng(bytes: Uint8Array, fileSize: number): boolean | undefined {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 45 || !signature.every((value, i) => bytes[i] === value)) return false;

  let offset = 8;
  let hasHeader = false;
  // Only the length and type of IDAT must be in the prefix. Its payload and
  // CRC must fit in the original file, even when they extend past the prefix.
  while (offset + 8 <= Math.min(bytes.length, MAX_PNG_HEADER_BYTES)) {
    const length = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0);
    const typeOffset = offset + 4;
    const dataOffset = offset + 8;
    const end = dataOffset + length;
    const chunkEnd = end + 4;
    if (chunkEnd > fileSize) return false;

    const type = String.fromCharCode(...bytes.subarray(typeOffset, dataOffset));
    if (!/^[A-Za-z]{4}$/.test(type)) return false;

    if (!hasHeader) {
      if (
        type !== 'IHDR' ||
        length !== 13 ||
        crc32(bytes, typeOffset, end) !==
          new DataView(bytes.buffer, bytes.byteOffset + end, 4).getUint32(0)
      )
        return false;
      hasHeader = true;
    } else if (type === 'IHDR') {
      return false;
    }
    if (type === 'acTL') return false;
    if (type === 'IDAT') return hasHeader;
    offset = chunkEnd;
  }
  // A metadata chunk can push the next chunk header past our first read.
  return offset + 8 <= Math.min(fileSize, MAX_PNG_HEADER_BYTES) ? undefined : false;
}

// Verify the exact bytes that we decode. Re-fetching an already displayed HTTP URL
// cannot establish whether the original response contained a static image.
export async function loadLocalQuadImage(path: string): Promise<HTMLImageElement | null> {
  if (!/^\/assets\/[^?#]+\.(?:png|jpe?g)(?:[?#]|$)/i.test(path)) return null;
  try {
    const response = await fetch(path, { mode: 'same-origin' });
    if (!response.ok) return null;
    const blob = await response.blob();
    const header = new Uint8Array(await blob.slice(0, INITIAL_HEADER_BYTES).arrayBuffer());
    const jpeg = isStaticJpeg(header);
    if (!jpeg) {
      const verified =
        isStaticPng(header, blob.size) ??
        isStaticPng(
          new Uint8Array(await blob.slice(0, MAX_PNG_HEADER_BYTES).arrayBuffer()),
          blob.size
        );
      if (!verified) return null;
    }
    const image = new Image();
    const source = URL.createObjectURL(blob);
    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = reject;
        image.src = source;
      });
      image.onload = image.onerror = null;
      const local = { source, token: nextToken++, png: jpeg ? undefined : blob };
      localQuadImages.set(image, local);
      // Sprite assignment runs in promise continuations of this task. Allow
      // portal preloads to use the verified bytes without retaining the file.
      if (local.png)
        setTimeout(() => {
          local.png = undefined;
        }, 0);
      image.addEventListener('load', () => localQuadImages.delete(image), { once: true });
      return image;
    } finally {
      URL.revokeObjectURL(source);
    }
  } catch {
    // Let the normal image loader handle unsupported URLs, CSP and decode errors.
    return null;
  }
}

export function prepareShiftedQuadImage(
  image: HTMLImageElement,
  copy: (bitmap: ImageBitmap, token: number) => void
): void {
  const local = localQuadImages.get(image);
  if (!local?.png || getQuadRasterToken(image) !== local.token) return;
  prepareShiftedBitmap(image, local.png, (bitmap) => {
    if (getQuadRasterToken(image) === local.token) copy(bitmap, local.token);
  });
}

export function getQuadRasterToken(image: HTMLImageElement): number | null {
  const local = localQuadImages.get(image);
  if (!local) return getStaticImageCacheToken(image);
  return image.complete && (image.currentSrc || image.src) === local.source ? local.token : null;
}

function checkImage(image: HTMLImageElement, state: ImageCacheState): void {
  const source = image.currentSrc || image.src;
  state.generation++;
  const generation = state.generation;
  state.source = source;
  state.token = null;
  state.checked = false;
  // Remote URLs can change content between fetch and decode; only immutable URI payloads are provable here.
  if (!/^(data:|blob:)/i.test(source) || !image.complete || image.naturalWidth <= 0) return;

  void fetch(source)
    .then((response) => {
      if (!response.ok) throw new Error('Image fetch failed');
      return response.arrayBuffer();
    })
    .then((buffer) => {
      if (
        state.generation !== generation ||
        (image.currentSrc || image.src) !== source ||
        !image.complete ||
        image.naturalWidth <= 0
      ) {
        return;
      }
      state.checked = true;
      const bytes = new Uint8Array(buffer);
      if (isStaticJpeg(bytes) || isStaticPng(bytes, bytes.length)) state.token = nextToken++;
    })
    .catch(() => {
      if (state.generation === generation) state.checked = true;
    });
}

/** Returns a stable token only after the loaded image is verified as static JPEG or PNG. */
export function getStaticImageCacheToken(image: HTMLImageElement): number | null {
  // Web Quad textures must keep the original draw order and blending on the destination canvas.
  if (localQuadImages.has(image)) return null;
  if (!image.complete || image.naturalWidth <= 0 || typeof image.addEventListener !== 'function')
    return null;

  const source = image.currentSrc || image.src;
  let state = states.get(image);
  if (!state) {
    state = {
      source,
      generation: 0,
      token: null,
      checked: false,
      onLoad: (event) => {
        const target = event.currentTarget as HTMLImageElement;
        const current = states.get(target);
        if (current) checkImage(target, current);
      },
    };
    states.set(image, state);
    image.addEventListener('load', state.onLoad);
    checkImage(image, state);
  } else if (state.source !== source) {
    checkImage(image, state);
  }

  return state.checked ? state.token : null;
}
