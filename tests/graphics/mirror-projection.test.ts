import { describe, expect, it } from 'vitest';
import type { MirrorFrameCorner } from '../../src/graphics/MirrorFrame';
import {
  createMirrorBillboard,
  alignMirrorBillboardToAnchorDepth,
  reflectAndProjectPolygon,
  reflectMirrorPoint,
  projectMirrorSprite,
} from '../../src/graphics/MirrorProjection';
import { getWallConvergenceAxis, type MirrorPlane } from '../../src/utils/MirrorMath';

const plane: MirrorPlane = { point: { x: 0, y: 0, z: 200 }, normal: { x: 0, y: 0, z: -1 } };
const corners = (points: Array<{ x: number; y: number; z: number }>): MirrorFrameCorner[] =>
  points.map((point) => ({ point, screen: { x: 0, y: 0 }, p: 1 }));
const view = { center: { x: 320, y: 180 }, zoom: 1 };

describe('reflectAndProjectPolygon', () => {
  it('continues a shared wall seam in a floor mirror when the viewport is above it', () => {
    const floor = { point: { x: 0, y: 0, z: 200 }, normal: { x: 0, y: -1, z: 0 } };
    const top = { x: -18, y: -80, z: 200 };
    const bottom = { x: -20, y: 2, z: 200 };
    const left = [{ x: -80, y: -80, z: 180 }, top, bottom, { x: -80, y: 2, z: 180 }];
    const right = [top, { x: 60, y: -80, z: 200 }, { x: 60, y: 2, z: 200 }, bottom];
    const axis = getWallConvergenceAxis([left, right], floor)!;
    const reflected = reflectMirrorPoint(top, floor, axis)!;
    const slope = (point: typeof top) =>
      (point.x / point.z - bottom.x / bottom.z) / (point.y / point.z - bottom.y / bottom.z);
    expect(slope(reflected)).toBeCloseTo(slope(top));
    expect(
      getWallConvergenceAxis([left], { ...floor, point: { x: 0, y: 100, z: 200 } })
    ).toBeUndefined();
  });

  it('keeps a side-on sprite at full width around its reflected feet', () => {
    const source = [
      { x: 0, y: -20, z: 15 },
      { x: 0, y: -20, z: 5 },
      { x: 0, y: 0, z: 5 },
      { x: 0, y: 0, z: 15 },
    ];
    const result = projectMirrorSprite({ x: 0, y: 0, z: 210 }, source, view, true)!;
    expect(result[0].x - result[1].x).toBeCloseTo(10 * view.zoom);
    expect(result[3].y - result[0].y).toBeCloseTo(20 * view.zoom);
    expect((result[2].x + result[3].x) / 2).toBeCloseTo(view.center.x);
    expect(result[3].y).toBeCloseTo(view.center.y);
    const inverted = projectMirrorSprite({ x: 0, y: 0, z: 210 }, source, view, false, true)!;
    expect(inverted[0].y).toBeGreaterThan(inverted[3].y);
  });
  it('reflects vertical extent through a horizontal plane without an extra flip', () => {
    const horizontal: MirrorPlane = { point: { x: 0, y: 1, z: 0 }, normal: { x: 0, y: -1, z: 0 } };
    const result = reflectAndProjectPolygon(
      corners([
        { x: -1, y: -2, z: 10 },
        { x: 1, y: -2, z: 10 },
        { x: 1, y: 0, z: 10 },
        { x: -1, y: 0, z: 10 },
      ]),
      horizontal,
      view
    );
    expect(result).not.toBeNull();
    expect(result!.points3D.map(({ y }) => y)).toEqual([4, 4, 2, 2]);
    expect(result!.points[0].y).toBeGreaterThan(result!.points[3].y);
  });
  it('builds a viewer-facing billboard with the original feet anchor and art dimensions', () => {
    const source = corners([
      { x: -2, y: -6, z: 10 },
      { x: 2, y: -6, z: 10 },
      { x: 2, y: 0, z: 10 },
      { x: -2, y: 0, z: 10 },
    ]);
    const result = createMirrorBillboard(source, { x: 10, y: 0, z: 10 })!;
    expect(result[0]).toEqual({ x: 0, y: -6, z: 8 });
    expect(result[2]).toEqual({ x: 0, y: 0, z: 12 });
    expect(source[0].point).toEqual({ x: -2, y: -6, z: 10 });
    expect(createMirrorBillboard(source, { x: NaN, y: 0, z: 0 })).toBeNull();
  });
  it('keeps a front-side Actor feet anchor reflectable when the billboard straddles the plane', () => {
    const billboard = [
      { x: -20, y: -50, z: 190 },
      { x: 20, y: -50, z: 210 },
      { x: 20, y: 0, z: 210 },
      { x: -20, y: 0, z: 190 },
    ];
    const anchor = { x: 0, y: 0, z: 190 };
    expect(reflectAndProjectPolygon(corners(billboard), plane, view)).toBeNull();
    const aligned = alignMirrorBillboardToAnchorDepth(billboard, anchor, plane)!;
    expect(aligned.every(({ z }) => z === 190)).toBe(true);
    expect(reflectAndProjectPolygon(corners(aligned), plane, view)).not.toBeNull();
    expect(alignMirrorBillboardToAnchorDepth(billboard, { ...anchor, z: 210 }, plane)).toBeNull();
  });
  it('keeps a crossing billboard on the front side of a horizontal floor plane', () => {
    const floor: MirrorPlane = { point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: -1, z: 0 } };
    const crossing = [
      { x: -1, y: -2, z: 10 },
      { x: 1, y: 1, z: 10 },
      { x: 1, y: 1, z: 12 },
      { x: -1, y: -2, z: 12 },
    ];
    const aligned = alignMirrorBillboardToAnchorDepth(crossing, { x: 0, y: -2, z: 11 }, floor)!;
    expect(aligned.every(({ y }) => y === -2)).toBe(true);
    expect(alignMirrorBillboardToAnchorDepth(crossing, { x: 0, y: 1, z: 11 }, floor)).toBeNull();
  });
  it('reflects all vertices through the plane and projects them in input order', () => {
    const result = reflectAndProjectPolygon(
      corners([
        { x: -10, y: -10, z: 100 },
        { x: 10, y: -10, z: 100 },
        { x: 10, y: 10, z: 100 },
        { x: -10, y: 10, z: 100 },
      ]),
      plane,
      view
    );
    expect(result).not.toBeNull();
    expect(result?.points3D).toEqual([
      { x: -10, y: -10, z: 300 },
      { x: 10, y: -10, z: 300 },
      { x: 10, y: 10, z: 300 },
      { x: -10, y: 10, z: 300 },
    ]);
    expect(result?.points).toHaveLength(4);
    expect(result?.points[0].x).toBeLessThan(view.center.x);
  });

  it('reflects along an authored oblique viewport axis while retaining the optical crossing plane', () => {
    const axis = { x: 0.6, y: 0, z: 0.8 };
    expect(reflectMirrorPoint({ x: 0, y: 0, z: 100 }, plane, axis)).toEqual({
      x: 150,
      y: 0,
      z: 300,
    });
    expect(reflectMirrorPoint({ x: 0, y: 0, z: 100 }, plane, { x: 1, y: 0, z: 0 })).toBeNull();
  });

  it('keeps billboard offsets orthogonal while skewing only the anchor', () => {
    const source = corners([
      { x: -20, y: -50, z: 100 },
      { x: 20, y: -50, z: 100 },
      { x: 20, y: 0, z: 100 },
      { x: -20, y: 0, z: 100 },
    ]);
    const axis = { x: 0.6, y: 0, z: 0.8 };
    const sourceAnchor = { x: 0, y: 0, z: 100 };
    const target = reflectMirrorPoint(sourceAnchor, plane, axis)!;
    const result = reflectAndProjectPolygon(source, plane, view, undefined, {
      source: sourceAnchor,
      target,
    });
    expect(result).not.toBeNull();
    expect(
      Math.hypot(
        result!.points3D[1].x - result!.points3D[0].x,
        result!.points3D[1].z - result!.points3D[0].z
      )
    ).toBeCloseTo(40);
    expect(result!.points3D[2].y - result!.points3D[0].y).toBeCloseTo(50);
  });

  it('rejects vertices behind the reflecting plane or polygons crossing it', () => {
    expect(
      reflectAndProjectPolygon(
        corners([
          { x: 0, y: 0, z: 250 },
          { x: 1, y: 0, z: 250 },
          { x: 0, y: 1, z: 250 },
        ]),
        plane,
        view
      )
    ).toBeNull();
    expect(
      reflectAndProjectPolygon(
        corners([
          { x: 0, y: 0, z: 100 },
          { x: 1, y: 0, z: 220 },
          { x: 0, y: 1, z: 100 },
        ]),
        plane,
        view
      )
    ).toBeNull();
  });

  it('preclips the reflected camera near plane and carries interpolated Quad UVs', () => {
    const vertical: MirrorPlane = {
      point: { x: 0, y: 0, z: 0 },
      normal: { x: -1, y: 0, z: 0 },
    };
    const result = reflectAndProjectPolygon(
      corners([
        { x: -100, y: -40, z: 100 },
        { x: 100, y: -40, z: 100 },
        { x: 100, y: 40, z: 100 },
        { x: -100, y: 40, z: 100 },
      ]),
      vertical,
      view,
      { x: 0.5, y: 0, z: -Math.sqrt(0.75) },
      undefined,
      undefined,
      1,
      true
    );

    expect(result?.clippedVertices).toHaveLength(4);
    expect(
      result!.clippedVertices!.every(({ point3D, screen, u, v }) =>
        [point3D.x, point3D.y, point3D.z, screen.x, screen.y, u, v].every(Number.isFinite)
      )
    ).toBe(true);
    expect(result!.clippedVertices!.every(({ point3D }) => point3D.z > 0)).toBe(true);
    expect(result!.clippedVertices!.some(({ u }) => u > 0 && u < 1)).toBe(true);
  });

  it('rejects fully behind and coplanar clipped Quads', () => {
    const vertical: MirrorPlane = {
      point: { x: 0, y: 0, z: 0 },
      normal: { x: -1, y: 0, z: 0 },
    };
    const behind = corners([
      { x: 10, y: -10, z: 100 },
      { x: 20, y: -10, z: 100 },
      { x: 20, y: 10, z: 100 },
      { x: 10, y: 10, z: 100 },
    ]);
    const coplanar = corners([
      { x: 0, y: -10, z: 100 },
      { x: 0, y: -10, z: 110 },
      { x: 0, y: 10, z: 110 },
      { x: 0, y: 10, z: 100 },
    ]);
    expect(
      reflectAndProjectPolygon(behind, vertical, view, undefined, undefined, undefined, 1, true)
    ).toBeNull();
    expect(
      reflectAndProjectPolygon(coplanar, vertical, view, undefined, undefined, undefined, 1, true)
    ).toBeNull();
  });

  it('accepts a source whose floor edge touches the plane at t=1', () => {
    const result = reflectAndProjectPolygon(
      corners([
        { x: -1, y: 0, z: 200 },
        { x: 1, y: 0, z: 200 },
        { x: 1, y: 1, z: 195 },
        { x: -1, y: 1, z: 195 },
      ]),
      plane,
      view
    );
    expect(result).not.toBeNull();
    expect(result!.points3D.slice(0, 2).map(({ z }) => z)).toEqual([200, 200]);
  });

  it('rejects invalid geometry and reflected points at/behind the near plane', () => {
    expect(reflectAndProjectPolygon([null, null, null] as any, plane, view)).toBeNull();
    expect(
      reflectAndProjectPolygon(
        corners([
          { x: 0, y: 0, z: Number.NaN },
          { x: 1, y: 0, z: 100 },
          { x: 0, y: 1, z: 100 },
        ]),
        plane,
        view
      )
    ).toBeNull();
    const nearPlane: MirrorPlane = {
      point: { x: 0, y: 0, z: 0.0000005 },
      normal: { x: 0, y: 0, z: -1 },
    };
    expect(
      reflectAndProjectPolygon(
        corners([
          { x: 0, y: 0, z: 0.0000001 },
          { x: 1, y: 0, z: 0.0000001 },
          { x: 0, y: 1, z: 0.0000001 },
        ]),
        nearPlane,
        view
      )
    ).toBeNull();
  });

  it('rejects rays whose plane intersection lies beyond the reflected point', () => {
    const planeInFrontOfReflectedImage: MirrorPlane = {
      point: { x: 0, y: 0, z: 200 },
      normal: { x: 0, y: 0, z: 1 },
    };
    expect(
      reflectAndProjectPolygon(
        corners([
          { x: 0, y: 0, z: 300 },
          { x: 1, y: 0, z: 300 },
          { x: 0, y: 1, z: 300 },
        ]),
        planeInFrontOfReflectedImage,
        view
      )
    ).toBeNull();
  });
});
