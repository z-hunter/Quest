import { describe, expect, it } from 'vitest';
import {
  createMirrorPlane,
  doPolygonsIntersect2D,
  getSignedDistanceToPlane,
  intersectRayPlane,
  isPointInPolygon2D,
  isValidMirrorVertexMap,
  reflectPoint,
  reflectVector,
  type Vector3,
} from '../../src/utils/MirrorMath';

const squareAtZ = (lastCornerZ = 5): Vector3[] => [
  { x: -1, y: -1, z: 5 },
  { x: 1, y: -1, z: 5 },
  { x: 1, y: 1, z: 5 },
  { x: -1, y: 1, z: lastCornerZ },
];
const square2D = (left: number, top: number, right: number, bottom: number) => [
  { x: left, y: top },
  { x: right, y: top },
  { x: right, y: bottom },
  { x: left, y: bottom },
];

describe('MirrorMath', () => {
  it('classifies polygon interiors, exteriors, and boundary points inclusively', () => {
    const polygon = square2D(0, 0, 4, 4);
    expect(isPointInPolygon2D({ x: 2, y: 2 }, polygon)).toBe(true);
    expect(isPointInPolygon2D({ x: 5, y: 2 }, polygon)).toBe(false);
    expect(isPointInPolygon2D({ x: 2, y: 0 }, polygon)).toBe(true);
    expect(isPointInPolygon2D({ x: 4, y: 4 }, polygon)).toBe(true);
    expect(isPointInPolygon2D({ x: 1, y: 1 }, square2D(0, 0, 4, 4).reverse())).toBe(true);
    expect(
      isPointInPolygon2D({ x: 1, y: 1 }, [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ])
    ).toBe(false);
    expect(isPointInPolygon2D({ x: Number.NaN, y: 1 }, polygon)).toBe(false);
  });

  it('detects polygon overlap from edge crossings, contact, and containment', () => {
    const outer = square2D(0, 0, 4, 4);
    expect(doPolygonsIntersect2D(outer, square2D(3, 1, 5, 3))).toBe(true);
    expect(doPolygonsIntersect2D(outer, square2D(4, 1, 6, 3))).toBe(true); // shared edge
    expect(doPolygonsIntersect2D(outer, square2D(4, 4, 6, 6))).toBe(true); // shared vertex
    expect(doPolygonsIntersect2D(outer, square2D(1, 1, 2, 2))).toBe(true);
    expect(doPolygonsIntersect2D(square2D(1, 1, 2, 2), outer)).toBe(true);
    expect(doPolygonsIntersect2D(outer, square2D(5, 1, 6, 3))).toBe(false);
    expect(
      doPolygonsIntersect2D(outer, [
        { x: 1, y: 1 },
        { x: 2, y: 2 },
      ])
    ).toBe(false);
    expect(doPolygonsIntersect2D(outer, square2D(Number.POSITIVE_INFINITY, 0, 2, 2))).toBe(false);
  });

  it('keeps overlap checks stable for small polygons at large coordinate offsets', () => {
    const offset = 1e12;
    const near = square2D(offset + 2, offset + 2, offset + 3, offset + 3);
    const far = square2D(offset + 5, offset + 5, offset + 6, offset + 6);
    expect(doPolygonsIntersect2D(square2D(offset, offset, offset + 4, offset + 4), near)).toBe(
      true
    );
    expect(doPolygonsIntersect2D(square2D(offset, offset, offset + 4, offset + 4), far)).toBe(
      false
    );
  });

  it('fits oblique planes perpendicular to both tangent directions and reflects signed distance', () => {
    const corners: Vector3[] = [
      { x: -1, y: -1, z: 5 - 0.3 + 0.2 },
      { x: 1, y: -1, z: 5 + 0.3 + 0.2 },
      { x: 1, y: 1, z: 5 + 0.3 - 0.2 },
      { x: -1, y: 1, z: 5 - 0.3 - 0.2 },
    ];
    const plane = createMirrorPlane(corners, { x: 0, y: 0, z: 0 });
    expect(plane).not.toBeNull();
    const tangentX = { x: 1, y: 0, z: 0.3 };
    const tangentY = { x: 0, y: 1, z: -0.2 };
    expect(
      plane!.normal.x * tangentX.x + plane!.normal.y * tangentX.y + plane!.normal.z * tangentX.z
    ).toBeCloseTo(0);
    expect(
      plane!.normal.x * tangentY.x + plane!.normal.y * tangentY.y + plane!.normal.z * tangentY.z
    ).toBeCloseTo(0);

    const point = { x: 0.25, y: -0.4, z: 5 + 0.3 * 0.25 - 0.2 * -0.4 + 2 };
    const before = getSignedDistanceToPlane(point, plane!)!;
    const reflected = reflectPoint(point, plane!)!;
    const after = getSignedDistanceToPlane(reflected, plane!)!;
    expect(before).not.toBe(0);
    expect(before * after).toBeLessThan(0);
    expect(after).toBeCloseTo(-before);
  });

  it('creates a normalized viewer-facing plane independent of corner winding', () => {
    const forward = createMirrorPlane(squareAtZ());
    const reversed = createMirrorPlane([...squareAtZ()].reverse());

    expect(forward?.normal.x).toBeCloseTo(0);
    expect(forward?.normal.y).toBeCloseTo(0);
    expect(forward?.normal.z).toBeCloseTo(-1);
    expect(reversed?.normal.x).toBeCloseTo(forward!.normal.x);
    expect(reversed?.normal.y).toBeCloseTo(forward!.normal.y);
    expect(reversed?.normal.z).toBeCloseTo(forward!.normal.z);
    expect(Math.hypot(forward!.normal.x, forward!.normal.y, forward!.normal.z)).toBeCloseTo(1);
  });

  it('reflects points and vectors and reports signed distance using a known plane', () => {
    const plane = createMirrorPlane(squareAtZ())!;

    expect(getSignedDistanceToPlane({ x: 2, y: 3, z: 7 }, plane)).toBe(-2);
    expect(reflectPoint({ x: 2, y: 3, z: 7 }, plane)).toEqual({ x: 2, y: 3, z: 3 });
    expect(reflectPoint({ x: -1, y: 0.5, z: 5 }, plane)).toEqual({ x: -1, y: 0.5, z: 5 });
    expect(reflectVector({ x: 1, y: 2, z: 3 }, plane)).toEqual({ x: 1, y: 2, z: -3 });
  });

  it('preserves tangential travel and reverses normal travel for a rotated mirror plane', () => {
    const tangent = { x: 0.8, y: 0, z: -0.6 };
    const normal = { x: 0.6, y: 0, z: 0.8 };
    const plane = createMirrorPlane([
      { x: 0, y: 0, z: 0 },
      { x: tangent.x, y: 0, z: tangent.z },
      { x: tangent.x, y: 1, z: tangent.z },
      { x: 0, y: 1, z: 0 },
    ])!;
    const travel = {
      x: 2 * tangent.x + 3 * normal.x,
      y: 0,
      z: 2 * tangent.z + 3 * normal.z,
    };
    const reflected = reflectVector(travel, plane)!;

    expect(reflected.x * tangent.x + reflected.z * tangent.z).toBeCloseTo(2);
    expect(reflected.x * normal.x + reflected.z * normal.z).toBeCloseTo(-3);
  });

  it('rejects degenerate, crossed, nonfinite, and meaningfully nonplanar corners', () => {
    expect(
      createMirrorPlane([
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 2, y: 0, z: 0 },
        { x: 3, y: 0, z: 0 },
      ])
    ).toBeNull();
    expect(
      createMirrorPlane([
        { x: 0, y: 0, z: 5 },
        { x: 1, y: 1, z: 5 },
        { x: 1, y: 0, z: 5 },
        { x: 0, y: 1, z: 5 },
      ])
    ).toBeNull();
    expect(createMirrorPlane(squareAtZ(Number.NaN))).toBeNull();
    expect(createMirrorPlane(squareAtZ(5.1))).toBeNull();

    expect(createMirrorPlane(squareAtZ(5.00001))).not.toBeNull();
    expect(createMirrorPlane(null as any)).toBeNull();
  });

  it('fits a mildly nonplanar plane and rejects warps outside the tolerance', () => {
    const mild = squareAtZ(5.01);
    const plane = createMirrorPlane(mild);
    expect(plane).not.toBeNull();
    expect(Math.abs(getSignedDistanceToPlane(mild[3], plane!)!)).toBeLessThan(0.01);
    expect(createMirrorPlane(squareAtZ(5.1))).toBeNull();
  });

  it('keeps the fitted plane stable with a large coordinate offset', () => {
    const source = squareAtZ(5.01);
    const reference = createMirrorPlane(source)!;
    const offset = source.map((point) => ({
      x: point.x + 1e9,
      y: point.y - 1e9,
      z: point.z + 1e9,
    }));
    const plane = createMirrorPlane(offset);
    expect(plane).not.toBeNull();
    const normalDot =
      plane!.normal.x * reference.normal.x +
      plane!.normal.y * reference.normal.y +
      plane!.normal.z * reference.normal.z;
    expect(Math.abs(normalDot)).toBeCloseTo(1, 5);
  });

  it('keeps the authored winding stable when the viewer is at grazing incidence', () => {
    const corners = squareAtZ();
    const onPlane = createMirrorPlane(corners, { x: 0, y: 0, z: 5 });
    const justEitherSide = createMirrorPlane(corners, { x: 0, y: 0, z: 5 + 1e-9 });

    expect(onPlane?.normal.z).toBeCloseTo(1);
    expect(justEitherSide?.normal.x).toBeCloseTo(onPlane!.normal.x);
    expect(justEitherSide?.normal.y).toBeCloseTo(onPlane!.normal.y);
    expect(justEitherSide?.normal.z).toBeCloseTo(onPlane!.normal.z);
  });

  it('accepts only cyclic and reversed cyclic vertex correspondences', () => {
    const valid: number[][] = [
      [0, 1, 2, 3],
      [1, 2, 3, 0],
      [2, 3, 0, 1],
      [3, 0, 1, 2],
      [0, 3, 2, 1],
      [3, 2, 1, 0],
      [2, 1, 0, 3],
      [1, 0, 3, 2],
    ];
    for (const mapping of valid) expect(isValidMirrorVertexMap(mapping)).toBe(true);
    expect(isValidMirrorVertexMap([0, 2, 1, 3])).toBe(false);
    expect(isValidMirrorVertexMap([0, 1, 2, 2])).toBe(false);
    expect(isValidMirrorVertexMap([0, 1, 2])).toBe(false);
    expect(isValidMirrorVertexMap(null as any)).toBe(false);
  });

  it('returns only finite forward ray-plane intersections', () => {
    const plane = createMirrorPlane(squareAtZ())!;

    expect(intersectRayPlane({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 2 }, plane)).toEqual({
      point: { x: 0, y: 0, z: 5 },
      t: 2.5,
    });
    expect(intersectRayPlane({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, plane)).toBeNull();
    expect(intersectRayPlane({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, plane)).toBeNull();
    expect(intersectRayPlane({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, plane)).toBeNull();
    expect(intersectRayPlane({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, null as any)).toBeNull();
  });
});
