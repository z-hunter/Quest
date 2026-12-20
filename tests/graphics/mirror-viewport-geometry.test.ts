import { describe, expect, it } from 'vitest';
import {
  createMirrorViewportFrame,
  overlapsMirrorViewport,
} from '../../src/graphics/MirrorViewportGeometry';
import type { Vector3 } from '../../src/utils/MirrorMath';

const corners = (points: Vector3[]) =>
  points.map((point) => ({ point, p: 1, screen: { x: 0, y: 0 } }));

describe('mirror viewport overlap', () => {
  it('includes partially overlapping and line-shaped bounds regardless of distance normal to the viewport', () => {
    const frame = createMirrorViewportFrame(
      corners([
        { x: 0, y: 0, z: 1 },
        { x: 10, y: 0, z: 1 },
        { x: 10, y: 0, z: 11 },
        { x: 0, y: 0, z: 11 },
      ]),
      [0, 1, 2, 3]
    )!;
    expect(frame).not.toBeNull();
    expect(
      overlapsMirrorViewport(frame, [
        { x: 9, y: -100, z: 5 },
        { x: 12, y: -100, z: 5 },
        { x: 12, y: -200, z: 5 },
        { x: 9, y: -200, z: 5 },
      ])
    ).toBe(true);
    expect(
      overlapsMirrorViewport(frame, [
        { x: 12, y: -1, z: 5 },
        { x: 13, y: -1, z: 5 },
        { x: 13, y: -2, z: 5 },
        { x: 12, y: -2, z: 5 },
      ])
    ).toBe(false);
  });

  it('rejects invalid mapping and nonfinite source geometry', () => {
    const input = corners([
      { x: 0, y: 0, z: 1 },
      { x: 10, y: 0, z: 1 },
      { x: 10, y: 10, z: 1 },
      { x: 0, y: 10, z: 1 },
    ]);
    expect(createMirrorViewportFrame(input, [0, 2, 1, 3])).toBeNull();
    const frame = createMirrorViewportFrame(input, [0, 1, 2, 3])!;
    expect(
      overlapsMirrorViewport(frame, [{ x: NaN, y: 0, z: 1 }, input[1].point, input[2].point])
    ).toBe(false);
  });
});
