import { afterEach, describe, expect, it, vi } from 'vitest';

import { getStaticImageCacheToken } from '../../src/graphics/staticImageCache';

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: number[] = []): number[] {
  const typeAndData = [...type].map((char) => char.charCodeAt(0)).concat(data);
  const length = data.length;
  const crc = crc32(new Uint8Array(typeAndData));
  return [
    (length >>> 24) & 255,
    (length >>> 16) & 255,
    (length >>> 8) & 255,
    length & 255,
    ...typeAndData,
    (crc >>> 24) & 255,
    (crc >>> 16) & 255,
    (crc >>> 8) & 255,
    crc & 255,
  ];
}

function png(animated = false, dataSize = 1): Uint8Array {
  return new Uint8Array([
    137,
    80,
    78,
    71,
    13,
    10,
    26,
    10,
    ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]),
    ...(animated ? chunk('acTL', [0, 0, 0, 1, 0, 0, 0, 0]) : []),
    ...chunk('IDAT', new Array(dataSize).fill(1)),
    ...chunk('IEND'),
  ]);
}

function image(source = '/image.png'): HTMLImageElement {
  const target = new EventTarget() as EventTarget & Partial<HTMLImageElement>;
  Object.assign(target, { src: source, currentSrc: source, complete: true, naturalWidth: 1 });
  return target as HTMLImageElement;
}

function response(bytes: Uint8Array) {
  return { ok: true, arrayBuffer: async () => bytes.slice().buffer };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

afterEach(() => vi.unstubAllGlobals());

describe('getStaticImageCacheToken', () => {
  it('returns a stable token after validating a static PNG and reuses the result', async () => {
    const fetchMock = vi.fn(async () => response(png()));
    vi.stubGlobal('fetch', fetchMock);
    const target = image('data:image/png;base64,AA==');

    expect(getStaticImageCacheToken(target)).toBeNull();
    await settle();
    const token = getStaticImageCacheToken(target);

    expect(token).toEqual(expect.any(Number));
    expect(getStaticImageCacheToken(target)).toBe(token);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not apply the header scan limit to the image data chunk', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response(png(false, 300_000)))
    );
    const target = image('blob:large-png');

    getStaticImageCacheToken(target);
    await settle();
    expect(getStaticImageCacheToken(target)).toEqual(expect.any(Number));
  });

  it('issues a new token after source replacement and after a load event', async () => {
    const fetchMock = vi.fn(async () => response(png()));
    vi.stubGlobal('fetch', fetchMock);
    const target = image('data:image/png;base64,AA==');

    getStaticImageCacheToken(target);
    await settle();
    const first = getStaticImageCacheToken(target);

    target.src = 'blob:replacement';
    target.currentSrc = target.src;
    expect(getStaticImageCacheToken(target)).toBeNull();
    await settle();
    const second = getStaticImageCacheToken(target);
    expect(second).not.toBe(first);

    target.dispatchEvent(new Event('load'));
    expect(getStaticImageCacheToken(target)).toBeNull();
    await settle();
    expect(getStaticImageCacheToken(target)).not.toBe(second);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['APNG', png(true)],
    ['GIF', new Uint8Array([71, 73, 70, 56, 57, 97, 1, 0, 1, 0])],
    [
      'invalid PNG CRC',
      (() => {
        const bytes = png();
        bytes[32] ^= 1;
        return bytes;
      })(),
    ],
    ['unknown bytes', new Uint8Array([1, 2, 3, 4])],
  ])('does not cache %s', async (_label, bytes) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response(bytes))
    );
    const target = image('data:image/png;base64,AA==');

    expect(getStaticImageCacheToken(target)).toBeNull();
    await settle();
    expect(getStaticImageCacheToken(target)).toBeNull();
  });

  it('does not publish an older fetch result after the source changes', async () => {
    let resolveOld!: (value: ReturnType<typeof response>) => void;
    const oldResponse = new Promise<ReturnType<typeof response>>((resolve) => {
      resolveOld = resolve;
    });
    const fetchMock = vi.fn().mockReturnValueOnce(oldResponse).mockResolvedValue(response(png()));
    vi.stubGlobal('fetch', fetchMock);
    const target = image('data:image/png;base64,AA==');

    getStaticImageCacheToken(target);
    target.src = 'blob:new-image';
    target.currentSrc = target.src;
    expect(getStaticImageCacheToken(target)).toBeNull();
    await settle();
    const newToken = getStaticImageCacheToken(target);
    expect(newToken).toEqual(expect.any(Number));

    resolveOld(response(png()));
    await settle();
    expect(getStaticImageCacheToken(target)).toBe(newToken);
  });

  it('accepts a JPEG signature and skips remote or cross-origin sources', async () => {
    const fetchMock = vi.fn(async () => response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])));
    vi.stubGlobal('fetch', fetchMock);
    const jpeg = image('data:image/jpeg;base64,AA==');
    expect(getStaticImageCacheToken(jpeg)).toBeNull();
    await settle();
    expect(getStaticImageCacheToken(jpeg)).toEqual(expect.any(Number));

    const remote = image('https://example.invalid/image.png');
    expect(getStaticImageCacheToken(remote)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
