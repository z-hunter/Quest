import { describe, expect, it } from 'vitest';
import { Geometry } from '../../src/utils/Geometry';

describe('Geometry polygon helpers', () => {
  it('finds polygon distance and nearest point', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(Geometry.getPointToPolygonDistance({ x: 5, y: 5 }, polygon)).toBe(0);
    expect(Geometry.getPointToPolygonDistance({ x: 15, y: 5 }, polygon)).toBe(5);
    expect(Geometry.getClosestPointOnPolygon({ x: 15, y: 5 }, polygon)).toEqual({ x: 10, y: 5 });
  });

  it('handles empty polygons and degenerate edges', () => {
    expect(Geometry.getPointToPolygonDistance({ x: 1, y: 1 }, [])).toBe(Number.POSITIVE_INFINITY);
    expect(Geometry.getClosestPointOnPolygon({ x: 2, y: 3 }, [])).toBeUndefined();
    expect(
      Geometry.getClosestPointOnPolygon({ x: 2, y: 3 }, [
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ])
    ).toEqual({ x: 1, y: 1 });
  });
});
