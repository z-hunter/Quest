import { describe, expect, it } from 'vitest';
import { projectCanvasParallaxPoint, unprojectCanvasParallaxPoint } from '../../src/utils/Parallax';

describe('camera-relative canvas projection', () => {
  it.each([0.5, 1, 2])('round-trips effective P %s at different zoom levels', (p) => {
    const center = { x: 320, y: 180 };
    const point = { x: 423, y: 71, p };
    for (const zoom of [0.5, 1, 2]) {
      const reconstructed = unprojectCanvasParallaxPoint(point, center, zoom);
      expect(reconstructed).not.toBeNull();
      const projected = projectCanvasParallaxPoint(reconstructed!, center, zoom);
      expect(projected!.x).toBeCloseTo(point.x);
      expect(projected!.y).toBeCloseTo(point.y);
    }
  });

  it('rejects invalid depth, zoom, and nonfinite coordinates', () => {
    const center = { x: 0, y: 0 };
    expect(unprojectCanvasParallaxPoint({ x: 1, y: 1, p: 0 }, center, 1)).toBeNull();
    expect(unprojectCanvasParallaxPoint({ x: Infinity, y: 1, p: 1 }, center, 1)).toBeNull();
    expect(unprojectCanvasParallaxPoint({ x: 1, y: 1, p: 1 }, center, 0)).toBeNull();
    expect(projectCanvasParallaxPoint({ x: 1, y: 1, z: -1 }, center, 1)).toBeNull();
  });
});
