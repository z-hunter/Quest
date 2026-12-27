import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQuadHomography } from '../../src/entities/QuadObject';
import { QuadRasterCache, rasterizeQuadTexture } from '../../src/graphics/QuadTextureRaster';

const camera = { x: 0, y: 0, zoom: 1 };

describe('Quad raster reuse', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps projected pixels independent from scratch draws and invalidates each raster input', () => {
    const cache = new QuadRasterCache();
    const store = vi.spyOn(cache, 'store');
    const writes: ImageData[] = [];
    const ctx = {
      drawImage: vi.fn(),
      getImageData: () => ({ data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]) }),
      createImageData: (width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
      putImageData: (image: ImageData) => writes.push(image),
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    const points = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
    ] as const;
    const options = {
      source: { naturalWidth: 2, currentSrc: 'fixture' } as HTMLImageElement,
      frame: { x: 0, y: 0, w: 2, h: 1 },
      homography: createQuadHomography(...points)!,
      screenVerts: points,
      width: 4,
      height: 4,
      repeatsX: 1,
      repeatsY: 1,
      flipX: false,
      flipY: false,
      retained: { cache, sourceKey: '1' },
    };
    expect(cache.beginFrame(camera)).toBe(false);
    expect(cache.beginFrame(camera)).toBe(true);
    rasterizeQuadTexture(options);
    const original = writes[0];
    rasterizeQuadTexture({ ...options, retained: undefined, flipX: true });
    expect(writes[1].data[0]).toBe(0);
    cache.beginFrame(camera);
    rasterizeQuadTexture(options);
    expect(writes[2]).toBe(original);
    expect(writes[2].data[0]).toBe(255);
    expect(store).toHaveBeenCalledTimes(1);

    const changes = [
      { retained: { cache, sourceKey: '2' } },
      { frame: { ...options.frame, y: 1 } },
      { screenVerts: [{ x: 0.1, y: 0 }, ...points.slice(1)] },
      { coverageVerts: [{ x: 1, y: 0 }, ...points.slice(1)] },
      { width: 3 },
      { height: 3 },
      { perspectiveAmount: 0.5 },
      { flipX: true },
      { flipY: true },
      { repeatsX: 2 },
      { repeatsY: 2 },
      { textureRotation: 90 },
      { separateFiltering: false },
      { farBlurStart: 2 },
      { farBlur: 1 },
    ];
    for (const change of changes) {
      store.mockClear();
      rasterizeQuadTexture({ ...options, ...change });
      rasterizeQuadTexture({ ...options, ...change });
      expect(store).toHaveBeenCalledTimes(1);
      expect(writes.at(-1)).not.toBe(original);
      expect(writes.at(-1)).toBe(writes.at(-2));
    }
    store.mockClear();
    rasterizeQuadTexture({ ...options, opaqueOnly: true });
    expect(store).not.toHaveBeenCalled();
    expect(writes.at(-1)).not.toBe(original);
  });

  it('releases unused results and clears them when the view changes', () => {
    const cache = new QuadRasterCache();
    const image = { data: new Uint8ClampedArray(16) } as ImageData;
    cache.beginFrame(camera);
    cache.beginFrame(camera);
    cache.store('a', image);
    cache.store('b', image);
    cache.beginFrame(camera);
    expect(cache.get('a')).toBe(image);
    cache.beginFrame(camera);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(image);
    expect(cache.beginFrame({ ...camera, x: 0.1 })).toBe(false);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.beginFrame({ ...camera, x: 0.2 })).toBe(false);
    expect(cache.beginFrame({ ...camera, x: 0.2 })).toBe(true);
    cache.store('c', image);
    expect(cache.beginFrame({ ...camera, x: 0.2, zoom: 2 })).toBe(false);
    expect(cache.get('c')).toBeUndefined();
  });

  it('bounds both total pixel storage and the number of small surfaces', () => {
    const cache = new QuadRasterCache();
    const large = { data: new Uint8ClampedArray(4 * 1024 * 1024) } as ImageData;
    const small = { data: new Uint8ClampedArray(4) } as ImageData;
    cache.beginFrame(camera);
    cache.beginFrame(camera);
    expect(cache.store('large', large)).toBe(true);
    expect(cache.store('overflow', small)).toBe(false);
    cache.beginFrame(camera);
    cache.beginFrame(camera);
    for (let i = 0; i < 64; i++) expect(cache.store(String(i), small)).toBe(true);
    expect(cache.store('overflow', small)).toBe(false);
    expect(cache.get('overflow')).toBeUndefined();
  });
});
