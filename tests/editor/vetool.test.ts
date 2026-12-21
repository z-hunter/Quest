import { describe, it, expect } from 'vitest';
import {
  getVideoFrameCount,
  getVideoFrameIndex,
  getVideoFrameSampleTime,
} from '../../src/utils/vetoolFrames';
import { calculateSpritesheetLayout, LayoutBox } from '../../src/utils/vetoolLayout';

describe('vetool frame timing', () => {
  it('keeps the last slider frame despite media clock rounding and clamps the clip end', () => {
    const fps = 24;
    const frameCount = getVideoFrameCount(4, fps);

    expect(frameCount).toBe(96);
    expect(getVideoFrameIndex(3.958333, fps, frameCount)).toBe(95);
    expect(getVideoFrameIndex(4, fps, frameCount)).toBe(95);
    expect(getVideoFrameIndex(3.958, fps, frameCount)).toBe(94);
    expect(getVideoFrameCount(3.958334, fps)).toBe(95);
  });

  it('seeks inside each frame, including a partial final interval', () => {
    const fps = 24;
    const duration = 3.98;
    const frameCount = getVideoFrameCount(duration, fps);

    expect(frameCount).toBe(96);
    expect(getVideoFrameSampleTime(94, fps, duration)).toBeCloseTo(3.9375);
    const sampleTime = getVideoFrameSampleTime(95, fps, duration);
    expect(sampleTime).toBeGreaterThan(95 / fps);
    expect(sampleTime).toBeLessThan(duration);
    expect(getVideoFrameIndex(sampleTime, fps, frameCount)).toBe(95);
  });

  it('has a frame for a clip shorter than the selected frame interval', () => {
    const duration = 0.02;
    const fps = 24;

    expect(getVideoFrameCount(duration, fps)).toBe(1);
    expect(getVideoFrameSampleTime(0, fps, duration)).toBeCloseTo(0.01);
    expect(getVideoFrameCount(0, fps)).toBe(0);
  });
});

describe('calculateSpritesheetLayout', () => {
  it('should compute start X coordinates and total sheet dimensions correctly', () => {
    const boxes: LayoutBox[] = [
      { id: 'box_a', colIndex: 0, w: 32, h: 48 },
      { id: 'box_b', colIndex: 1, w: 48, h: 48 },
    ];
    const result = calculateSpritesheetLayout(boxes, 6);
    expect(result.totalWidth).toBe(80);
    expect(result.totalHeight).toBe(288); // 6 * 48
    expect(result.colX['box_a']).toBe(0);
    expect(result.colX['box_b']).toBe(32);
  });

  it('should handle different heights and take the maximum for total height', () => {
    const boxes: LayoutBox[] = [
      { id: 'box_a', colIndex: 1, w: 32, h: 64 },
      { id: 'box_b', colIndex: 0, w: 32, h: 32 },
    ];
    const result = calculateSpritesheetLayout(boxes, 4);
    expect(result.totalWidth).toBe(64);
    expect(result.totalHeight).toBe(256); // 4 * 64
    expect(result.colX['box_b']).toBe(0); // colIndex 0 first
    expect(result.colX['box_a']).toBe(32); // colIndex 1 second
  });

  it('should return zeros for empty list', () => {
    const result = calculateSpritesheetLayout([], 10);
    expect(result.totalWidth).toBe(0);
    expect(result.totalHeight).toBe(0);
  });
});
