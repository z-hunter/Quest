import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQuadHomography, type QuadObject } from '../../src/entities/QuadObject';
import { Box3DFrameRasters, rasterizeQuadTexture } from '../../src/graphics/QuadTextureRaster';

describe('Box3DFrameRasters', () => {
  it('limits retained pixels and reuses only storage across frames', () => {
    const rasters = new Box3DFrameRasters();
    const ctx = {
      createImageData: vi.fn((width, height) => ({ width, height })),
    } as unknown as CanvasRenderingContext2D;
    const faces = Array.from({ length: 8 }, () => ({}) as QuadObject);
    expect(rasters.acquire(ctx, 513, 512)).toBeNull();
    for (const face of faces) {
      rasters.set(face, rasters.acquire(ctx, 512, 512)!);
    }
    expect(rasters.acquire(ctx, 1, 1)).toBeNull();
    expect(ctx.createImageData).toHaveBeenCalledTimes(8);
    const first = rasters.get(faces[0]);
    rasters.beginFrame();
    expect(rasters.get(faces[0])).toBeUndefined();
    expect(rasters.acquire(ctx, 512, 512)).toBe(first);
    expect(rasters.acquire(ctx, 420, 300)).toMatchObject({ width: 420, height: 300 });
  });
});

describe('rasterizeQuadTexture', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the projective inverse map and clips its reusable output to the viewport', () => {
    const sourcePixels = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
    ]);
    const readPixels = vi.fn((_x: number, _y: number, width: number, height: number) => ({
      data:
        width === 1 && height === 1
          ? new Uint8ClampedArray([128, 128, 128, 255])
          : width === 1
            ? new Uint8ClampedArray([128, 128, 0, 255, 128, 128, 255, 255])
            : sourcePixels,
    }));
    let output: ImageData | undefined;
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          imageSmoothingQuality: 'low',
          drawImage: vi.fn(),
          getImageData: readPixels,
          createImageData: (width: number, height: number) => ({
            width,
            height,
            data: new Uint8ClampedArray(width * height * 4),
          }),
          putImageData: (image: ImageData) => {
            output = image;
          },
        }),
      }),
    });
    const points = [
      { x: -1, y: 0 },
      { x: 4, y: 0 },
      { x: 3, y: 4 },
      { x: 1, y: 4 },
    ] as const;
    const options = {
      source: { naturalWidth: 2, currentSrc: 'fixture' } as HTMLImageElement,
      frame: { x: 0, y: 0, w: 2, h: 2 },
      homography: createQuadHomography(...points)!,
      screenVerts: points,
      width: 4,
      height: 4,
      repeatsX: 1,
      repeatsY: 1,
      flipX: false,
      flipY: false,
    };
    const result = rasterizeQuadTexture(options);

    expect(result?.rect).toEqual({ x: 0, y: 0 });
    expect(result?.canvas.width).toBe(4);
    expect(result?.canvas.height).toBe(4);
    expect(Array.from(output!.data.slice(0, 4))).toEqual([255, 0, 0, 255]);
    const lowerInterior = (3 * 4 + 1) * 4;
    expect(Array.from(output!.data.slice(lowerInterior, lowerInterior + 4))).toEqual([
      0, 0, 255, 255,
    ]);

    const middle = (2 * 4 + 1) * 4;
    expect(Array.from(output!.data.slice(middle, middle + 4))).toEqual([255, 0, 0, 255]);
    rasterizeQuadTexture({ ...options, perspectiveAmount: 0 });
    expect(Array.from(output!.data.slice(middle, middle + 4))).toEqual([0, 0, 255, 255]);

    rasterizeQuadTexture({ ...options, repeatsX: 16 });
    expect(readPixels).toHaveBeenCalledWith(0, 0, 1, 2);
    expect(Array.from(output!.data.slice(0, 4))).toEqual([128, 128, 0, 255]);

    readPixels.mockClear();
    rasterizeQuadTexture({ ...options, height: 1, repeatsX: 16 });
    expect(Array.from(output!.data.slice(0, 4))).toEqual([128, 128, 0, 255]);
    expect(readPixels).not.toHaveBeenCalled();

    rasterizeQuadTexture({ ...options, repeatsX: 16, separateFiltering: false });
    expect(Array.from(output!.data.slice(0, 4))).toEqual([128, 128, 128, 255]);

    rasterizeQuadTexture({ ...options, repeatsX: 16, farBlurStart: 1, farBlur: 1 });
    expect(Array.from(output!.data.slice(0, 4))).toEqual([128, 128, 128, 255]);

    // At 16x zoom the bottom is offscreen. Two distant source texels still
    // produce distinct colors across the visible top of the original Quad.
    const zoomed = points.map(({ x, y }) => ({ x: (x - 1.5) * 16 + 2, y: y * 16 }));
    const resultZoomed = rasterizeQuadTexture({
      ...options,
      repeatsX: 16,
      screenVerts: zoomed,
      homography: createQuadHomography(zoomed[0], zoomed[1], zoomed[2], zoomed[3])!,
    });
    expect(resultZoomed?.canvas.height).toBe(4);
    expect(Array.from(output!.data.slice(0, 16))).toEqual([
      0, 255, 0, 255, 0, 255, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255,
    ]);
  });
});
