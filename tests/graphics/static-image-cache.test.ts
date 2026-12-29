import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getQuadRasterToken,
  getStaticImageCacheToken,
  loadLocalQuadImage,
  prepareShiftedQuadImage,
} from '../../src/graphics/staticImageCache';
import { AssetLoader } from '../../src/core/AssetLoader';
import { prepareShiftedBitmap } from '../../src/graphics/shiftedTextureBitmap';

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

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('local Quad images', () => {
  function mockImages(bytes: Uint8Array, failBlob = false) {
    const fetchMock = vi.fn(
      async () =>
        new Response(bytes.slice().buffer, {
          headers: { 'Content-Type': 'image/png' },
        })
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'Image',
      class extends EventTarget {
        naturalWidth = 1;
        naturalHeight = 1;
        complete = true;
        currentSrc = '';
        onload?: () => void;
        onerror?: () => void;
        set src(value: string) {
          this.currentSrc = value;
          if (failBlob && value.startsWith('blob:')) this.onerror?.();
          else this.onload?.();
        }
      }
    );
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    return { fetchMock, revoke };
  }

  it('deduplicates verified local PNGs without enabling the retained bitmap layer', async () => {
    const { fetchMock, revoke } = mockImages(png());
    const assets = new AssetLoader();
    const path = '/assets/wall.png?v=2';
    const [first, second] = await Promise.all([
      assets.loadImage(path, true),
      assets.loadImage(path, true),
    ]);
    expect(await assets.loadImage(path)).toBe(first);
    expect(second).toBe(first);
    expect(assets.getImageCacheStats().imageCount).toBe(1);
    expect(getQuadRasterToken(first)).toEqual(expect.any(Number));
    expect(getStaticImageCacheToken(first)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith(first.currentSrc);
    first.src = '/assets/other.png';
    expect(getQuadRasterToken(first)).toBeNull();
    first.dispatchEvent(new Event('load'));
    expect(getQuadRasterToken(first)).toBeNull();
  });

  it('keeps animated, external and ordinary sprite sources out of the raster cache', async () => {
    const { fetchMock, revoke } = mockImages(png(true));
    const assets = new AssetLoader();
    const animated = await assets.loadImage('/assets/animated.png', true);
    expect(animated.currentSrc).toBe('/assets/animated.png');
    expect(getQuadRasterToken(animated)).toBeNull();
    expect(await loadLocalQuadImage('https://example.com/image.jpg')).toBeNull();
    expect(getQuadRasterToken(await assets.loadImage('/assets/actor.png'))).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('reads a bounded header but sends the complete PNG to the decoder', async () => {
    const bytes = png(false, 300_000);
    mockImages(bytes);
    const read = vi.spyOn(Blob.prototype, 'arrayBuffer');
    const create = vi.spyOn(URL, 'createObjectURL');
    const result = await loadLocalQuadImage('/assets/large.png');
    expect(result).not.toBeNull();
    expect(getQuadRasterToken(result!)).toEqual(expect.any(Number));
    expect(create.mock.calls[0][0]).toHaveProperty('size', bytes.length);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.contexts[0].size).toBe(4096);
  });

  it('rejects a truncated IDAT even when its header fits in the inspected prefix', async () => {
    const bytes = png(false, 300_000);
    mockImages(bytes.subarray(0, bytes.length - 13));
    expect(await loadLocalQuadImage('/assets/truncated.png')).toBeNull();
  });

  it.each([0, 1])('enforces the PNG header limit at 256 KiB + %i bytes', async (extra) => {
    const bytes = png();
    const afterIHDR = 33;
    const idatStart = 256 * 1024 + extra - 8;
    const padding = chunk('vpAg', new Array(idatStart - afterIHDR - 12).fill(0));
    mockImages(
      new Uint8Array([...bytes.slice(0, afterIHDR), ...padding, ...bytes.slice(afterIHDR)])
    );
    const result = await loadLocalQuadImage('/assets/metadata.png');
    if (extra === 0) expect(result).not.toBeNull();
    else expect(result).toBeNull();
  });

  it('detects an animation control chunk beyond the initial read', async () => {
    const bytes = png(true);
    const padding = chunk('vpAg', new Array(4096).fill(0));
    mockImages(new Uint8Array([...bytes.slice(0, 33), ...padding, ...bytes.slice(33)]));
    expect(await loadLocalQuadImage('/assets/animated.png')).toBeNull();
  });

  it('revokes an undecodable blob and falls back to the original URL', async () => {
    const { revoke } = mockImages(png(), true);
    const result = await new AssetLoader().loadImage('/assets/fixture.png', true);
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(result.currentSrc).toBe('/assets/fixture.png');
    expect(getQuadRasterToken(result)).toBeNull();
  });

  it('does not delay a load and shares a single decode for synchronous copies', async () => {
    mockImages(png());
    const bitmap = { width: 1, height: 1, close: vi.fn() };
    let resolve!: (value: typeof bitmap) => void;
    const pending = new Promise<typeof bitmap>((done) => {
      resolve = done;
    });
    const create = vi.fn(() => pending);
    vi.stubGlobal('createImageBitmap', create);
    const loader = new AssetLoader();
    const image = await loader.loadImage('/assets/tile.png', true);
    expect(create).not.toHaveBeenCalled();
    const copy = vi.fn(() => expect(bitmap.close).not.toHaveBeenCalled());
    prepareShiftedQuadImage(image, copy);
    prepareShiftedQuadImage(image, copy);
    expect(create).toHaveBeenCalledTimes(1);
    expect(await loader.loadImage('/assets/tile.png')).toBe(image);
    expect(copy).not.toHaveBeenCalled();
    resolve(bitmap);
    await settle();
    expect(copy).toHaveBeenCalledTimes(2);
    expect(copy).toHaveBeenCalledWith(bitmap, getQuadRasterToken(image));
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it('drops the original Blob after sprite assignment', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    mockImages(png());
    const create = vi.fn();
    vi.stubGlobal('createImageBitmap', create);
    const image = await new AssetLoader().loadImage('/assets/tile.png', true);
    vi.runAllTimers();
    prepareShiftedQuadImage(image, vi.fn());
    expect(create).not.toHaveBeenCalled();
    expect(getQuadRasterToken(image)).not.toBeNull();
  });

  it('skips ordinary sprites, JPEGs and animated PNGs', async () => {
    const create = vi.fn();
    vi.stubGlobal('createImageBitmap', create);
    const loader = new AssetLoader();
    mockImages(png());
    prepareShiftedQuadImage(await loader.loadImage('/assets/sprite.png'), vi.fn());
    mockImages(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
    prepareShiftedQuadImage(await loader.loadImage('/assets/photo.jpg', true), vi.fn());
    mockImages(png(true));
    prepareShiftedQuadImage(await loader.loadImage('/assets/animated.png', true), vi.fn());
    expect(create).not.toHaveBeenCalled();
  });

  it.each(['missing', 'throw', 'reject'])(
    'keeps the normal image when createImageBitmap is %s',
    async (mode) => {
      mockImages(png());
      const fail = () => {
        throw new Error('unsupported decoder');
      };
      vi.stubGlobal(
        'createImageBitmap',
        mode === 'missing' ? undefined : mode === 'throw' ? fail : async () => fail()
      );
      const image = await new AssetLoader().loadImage('/assets/tile.png', true);
      const copy = vi.fn();
      prepareShiftedQuadImage(image, copy);
      await settle();
      expect(copy).not.toHaveBeenCalled();
      expect(getQuadRasterToken(image)).not.toBeNull();
    }
  );

  it.each(['replacement', 'size mismatch', 'copy failure'])(
    'closes unused bitmaps on %s',
    async (reason) => {
      mockImages(png());
      const bitmap = { width: reason === 'size mismatch' ? 2 : 1, height: 1, close: vi.fn() };
      vi.stubGlobal('createImageBitmap', async () => bitmap);
      const image = await new AssetLoader().loadImage('/assets/tile.png', true);
      const copy = vi.fn(() => {
        throw new Error('draw failed');
      });
      prepareShiftedQuadImage(image, copy);
      if (reason === 'replacement') image.dispatchEvent(new Event('load'));
      await settle();
      expect(copy).toHaveBeenCalledTimes(reason === 'copy failure' ? 1 : 0);
      expect(bitmap.close).toHaveBeenCalledTimes(1);
    }
  );

  it('limits concurrent bitmap jobs even for tiny images', async () => {
    const create = vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() }));
    vi.stubGlobal('createImageBitmap', create);
    const copy = vi.fn();
    for (let i = 0; i < 5; i++) {
      const image = { naturalWidth: 1, naturalHeight: 1 } as HTMLImageElement;
      prepareShiftedBitmap(image, new Blob(), copy);
    }
    await settle();
    expect(create).toHaveBeenCalledTimes(4);
    expect(copy).toHaveBeenCalledTimes(4);
  });

  it('limits concurrent RGBA bytes and releases reservations on completion', async () => {
    mockImages(png());
    const bitmap = { width: 2048, height: 2048, close: vi.fn() };
    const create = vi.fn(async () => bitmap);
    vi.stubGlobal('createImageBitmap', create);
    const loader = new AssetLoader();
    const images = await Promise.all(
      ['a', 'b'].map((name) => loader.loadImage('/assets/' + name + '.png', true))
    );
    for (const image of images) Object.assign(image, { naturalWidth: 2048, naturalHeight: 2048 });
    const copy = vi.fn();
    prepareShiftedQuadImage(images[0], copy);
    prepareShiftedQuadImage(images[1], copy);
    expect(create).toHaveBeenCalledTimes(1);
    await settle();
    prepareShiftedQuadImage(images[1], copy);
    await settle();
    expect(create).toHaveBeenCalledTimes(2);
    expect(bitmap.close).toHaveBeenCalledTimes(2);
  });
});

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
