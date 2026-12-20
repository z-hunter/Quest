import { describe, expect, it } from 'vitest';
import {
  computeMirrorCrop,
  DEFAULT_MIRROR_CROP_PIXEL_BUDGET,
  MAX_MIRROR_CROP_DIMENSION,
  MAX_MIRROR_RENDER_SCALE,
} from '../../src/graphics/MirrorCrop';

const corners = (left: number, top: number, right: number, bottom: number) => [
  { x: left, y: top },
  { x: right, y: top },
  { x: right, y: bottom },
  { x: left, y: bottom },
];

describe('computeMirrorCrop', () => {
  it('clips a partially offscreen aperture to the logical canvas', () => {
    expect(computeMirrorCrop(corners(-20, 10, 40, 50), 100, 80)).toEqual({
      x: 0,
      y: 10,
      width: 40,
      height: 40,
      targetWidth: 40,
      targetHeight: 40,
      renderScale: 1,
    });
  });

  it('rejects fully offscreen, invalid, and subpixel crops', () => {
    expect(computeMirrorCrop(corners(120, 10, 140, 50), 100, 80)).toBeNull();
    expect(
      computeMirrorCrop(
        [
          { x: 90, y: -20 },
          { x: 120, y: 10 },
          { x: 120, y: 18 },
          { x: 90, y: -12 },
        ],
        100,
        80
      )
    ).toBeNull();
    expect(computeMirrorCrop(corners(1, 1, 1.5, 50), 100, 80)).toBeNull();
    expect(
      computeMirrorCrop(
        [
          { x: 0, y: 0 },
          { x: 50, y: 50 },
          { x: 50.001, y: 50 },
          { x: 0.001, y: 0 },
        ],
        100,
        80
      )
    ).toBeNull();
    expect(
      computeMirrorCrop(
        [
          { x: 0, y: 0 },
          { x: Infinity, y: 0 },
          { x: 1, y: 1 },
          { x: 0, y: 1 },
        ],
        100,
        80
      )
    ).toBeNull();
    expect(computeMirrorCrop(corners(0, 0, 20, 20), 0, 80)).toBeNull();
  });

  it('bounds render scale and target pixels for very large dimensions', () => {
    const crop = computeMirrorCrop(corners(-1, -1, 1e12, 1e12), 1e12, 1e12, 1e9)!;
    expect(crop).not.toBeNull();
    expect(crop.renderScale).toBeLessThanOrEqual(MAX_MIRROR_RENDER_SCALE);
    expect(crop.targetWidth * crop.targetHeight).toBeLessThanOrEqual(
      DEFAULT_MIRROR_CROP_PIXEL_BUDGET
    );
    expect(crop.targetWidth).toBeLessThanOrEqual(MAX_MIRROR_CROP_DIMENSION);
    expect(crop.targetHeight).toBeLessThanOrEqual(MAX_MIRROR_CROP_DIMENSION);
    expect(Number.isSafeInteger(crop.targetWidth)).toBe(true);
    expect(Number.isSafeInteger(crop.targetHeight)).toBe(true);
  });

  it('caps a pathological aspect ratio without a long dimension-sized loop', () => {
    const crop = computeMirrorCrop(corners(0, 0, 1e12, 100), 1e12, 100, 2)!;
    expect(crop.targetWidth).toBeLessThanOrEqual(MAX_MIRROR_CROP_DIMENSION);
    expect(crop.targetHeight).toBeLessThanOrEqual(MAX_MIRROR_CROP_DIMENSION);
    expect(crop.targetWidth * crop.targetHeight).toBeLessThanOrEqual(
      DEFAULT_MIRROR_CROP_PIXEL_BUDGET
    );
    expect(crop.renderScale).toBeLessThanOrEqual(2);
  });

  it('honors a smaller pixel budget and uses the default scale when omitted', () => {
    const crop = computeMirrorCrop(corners(0, 0, 100, 100), 200, 200, undefined, 100)!;
    expect(crop.targetWidth * crop.targetHeight).toBeLessThanOrEqual(100);
    expect(crop.renderScale).toBeCloseTo(0.1);
  });

  it('rejects nonpositive and nonfinite scale values', () => {
    expect(computeMirrorCrop(corners(0, 0, 20, 20), 100, 100, 0)).toBeNull();
    expect(computeMirrorCrop(corners(0, 0, 20, 20), 100, 100, Number.NaN)).toBeNull();
    expect(computeMirrorCrop(corners(0, 0, 20, 20), 100, 100, Number.POSITIVE_INFINITY)).toBeNull();
  });
});
