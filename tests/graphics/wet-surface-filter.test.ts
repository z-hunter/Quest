import { describe, expect, it } from 'vitest';
import {
  applyWetSurface,
  getBuiltInWetSurfaceMap,
  type WetSurfaceMap,
} from '../../src/graphics/WetSurfaceFilter';
import { DEFAULT_MIRROR_WET_SURFACE } from '../../src/systems/ComponentSystem';

function image(width: number, height: number, pixels: number[]): ImageData {
  return { width, height, data: new Uint8ClampedArray(pixels) } as ImageData;
}

function config(overrides: Partial<typeof DEFAULT_MIRROR_WET_SURFACE> = {}) {
  return {
    ...DEFAULT_MIRROR_WET_SURFACE,
    enabled: true,
    reflectionOpacity: 1,
    blurX: 0,
    blurY: 0,
    distortionX: 0,
    distortionY: 0,
    distortionMap: 'none',
    wetnessMap: 'none',
    ...overrides,
  };
}

function solidMap(value: number): WetSurfaceMap {
  return { width: 1, height: 1, data: new Uint8ClampedArray([value, value, value, 255]) };
}

describe('wet surface CPU filter', () => {
  it('rotates each map independently clockwise', () => {
    const source = image(2, 1, [255, 0, 0, 255, 0, 255, 0, 255]);
    const target = image(2, 1, Array(8).fill(0));
    const map = {
      width: 1,
      height: 2,
      data: new Uint8ClampedArray([0, 0, 0, 255, 255, 0, 0, 255]),
    };
    const uv = { values: new Float32Array([0.25, 0.25, 0.75, 0.25]), renderScale: 1 };
    applyWetSurface(source, target, config({ wetnessRotation: 90 }), uv, null, map);
    expect([target.data[3], target.data[7]]).toEqual([255, 0]);
    applyWetSurface(
      source,
      target,
      config({ distortionRotation: 90, distortionX: 1 }),
      uv,
      map,
      null
    );
    expect([target.data[1], target.data[4]]).toEqual([255, 255]);
  });

  it('keeps zero-radius pixels unchanged and clears RGB at zero alpha', () => {
    const source = image(2, 1, [220, 80, 40, 255, 99, 22, 11, 0]);
    const target = image(2, 1, [0, 0, 0, 0, 0, 0, 0, 0]);
    applyWetSurface(
      source,
      target,
      config(),
      { values: new Float32Array([0, 0, 1, 0]), renderScale: 1 },
      null,
      null
    );
    expect([...target.data]).toEqual([220, 80, 40, 255, 0, 0, 0, 0]);
  });

  it('matches a transparent-edge 3-pixel box blur in premultiplied RGBA', () => {
    const source = image(3, 1, [255, 0, 0, 0, 0, 0, 255, 255, 0, 255, 0, 0]);
    const target = image(3, 1, new Array(12).fill(0));
    applyWetSurface(
      source,
      target,
      config({ blurX: 1 }),
      { values: new Float32Array(6), renderScale: 1 },
      null,
      null
    );
    expect([...target.data]).toEqual([0, 0, 255, 85, 0, 0, 255, 85, 0, 0, 255, 85]);
  });

  it('supports independent zero and full wetness masks', () => {
    const source = image(1, 1, [40, 100, 200, 200]);
    const uv = { values: new Float32Array([0.25, 0.75]), renderScale: 1 };
    const dry = image(1, 1, [0, 0, 0, 0]);
    const wet = image(1, 1, [0, 0, 0, 0]);
    applyWetSurface(source, dry, config(), uv, null, solidMap(0));
    applyWetSurface(source, wet, config(), uv, null, solidMap(255));
    expect([...dry.data]).toEqual([0, 0, 0, 0]);
    expect([...wet.data]).toEqual([...source.data]);
  });

  it('uses only the red wetness channel and wraps mask sampling at UV seams', () => {
    const source = image(2, 1, [90, 40, 20, 255, 90, 40, 20, 255]);
    const target = image(2, 1, new Array(8).fill(0));
    const map = {
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 255, 255]),
    };
    applyWetSurface(
      source,
      target,
      config(),
      { values: new Float32Array([0, 0.5, 1, 0.5]), renderScale: 1 },
      null,
      map
    );
    expect(target.data[3]).toBe(target.data[7]);
    expect(target.data[3]).toBe(128);
  });

  it('uses transparent pixels beyond the physical image edge without wrapping', () => {
    const source = image(2, 1, [255, 40, 20, 255, 0, 0, 0, 0]);
    const target = image(2, 1, new Array(8).fill(0));
    const shiftRight = { width: 1, height: 1, data: new Uint8ClampedArray([255, 128, 0, 255]) };
    applyWetSurface(
      source,
      target,
      config({ distortionX: 1 }),
      { values: new Float32Array([0.25, 0.5, 0.75, 0.5]), renderScale: 1 },
      shiftRight,
      null
    );
    expect([...target.data]).toEqual(new Array(8).fill(0));
  });

  it('returns deterministic, tiling built-in maps', () => {
    const first = getBuiltInWetSurfaceMap('distortion');
    const second = getBuiltInWetSurfaceMap('distortion');
    expect(first).toBe(second);
    expect(first.width).toBe(first.height);
    expect([...first.data]).toEqual([...getBuiltInWetSurfaceMap('distortion').data]);
    const source = image(3, 1, [200, 0, 0, 255, 0, 200, 0, 255, 0, 0, 200, 255]);
    const a = image(3, 1, new Array(12).fill(0));
    const b = image(3, 1, new Array(12).fill(0));
    const settings = config({ distortionX: 1, distortionY: 0 });
    applyWetSurface(
      source,
      a,
      settings,
      { values: new Float32Array([0.3, 0.5, 0, 0.5, 0.3, 0.5]), renderScale: 1 },
      first,
      null
    );
    applyWetSurface(
      source,
      b,
      settings,
      { values: new Float32Array([0.3, 0.5, 1, 0.5, 0.3, 0.5]), renderScale: 1 },
      first,
      null
    );
    expect([...a.data.slice(4, 8)]).toEqual([...b.data.slice(4, 8)]);
  });

  it('builds maps with stronger horizontal than vertical correlation and broken wet areas', () => {
    for (const kind of ['distortion', 'wetness'] as const) {
      const map = getBuiltInWetSurfaceMap(kind);
      let horizontal = 0;
      let vertical = 0;
      for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
          const index = (y * map.width + x) * 4;
          const right = (y * map.width + ((x + 1) % map.width)) * 4;
          const below = (((y + 1) % map.height) * map.width + x) * 4;
          horizontal += Math.abs(map.data[index] - map.data[right]);
          vertical += Math.abs(map.data[index] - map.data[below]);
        }
      }
      expect(horizontal).toBeLessThan(vertical * 0.5);
      if (kind === 'wetness') {
        expect(map.data.some((value, index) => index % 4 === 0 && value === 0)).toBe(true);
        expect(map.data.some((value, index) => index % 4 === 0 && value === 255)).toBe(true);
      }
    }
  });
});
