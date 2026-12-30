import type { MirrorFrameCorner } from './MirrorFrame';
import type { MirrorPlane, Vector3 } from '../utils/MirrorMath';
import { getSignedDistanceToPlane, intersectRayPlane, reflectPoint } from '../utils/MirrorMath';
import {
  getParallaxFocalLength,
  projectCanvasParallaxPoint,
  type Point2D,
} from '../utils/Parallax';
import { getMirrorPolygonTolerance, isMirrorPolygonOnFrontSide } from './MirrorPlaneSide';

const CAMERA_ORIGIN: Vector3 = { x: 0, y: 0, z: 0 };
const MIN_DEPTH = 1e-6;
const MIN_AXIS_NORMAL_DOT = 0.05;

export interface MirrorProjectionView {
  readonly center: Point2D;
  readonly zoom: number;
  readonly focalLength?: number;
}

export interface ProjectedMirrorPolygon {
  /** Reflected camera-space vertices, in the same order as the input polygon. */
  readonly points3D: readonly Vector3[];
  /** Logical-canvas positions corresponding to points3D. */
  readonly points: readonly Point2D[];
}

export interface MirrorBillboardAnchor {
  source: Vector3;
  target: Vector3;
}

/** Project a camera-facing sprite at its reflected feet, independent of observer yaw. */
export function projectMirrorSprite(
  anchor: Vector3,
  source: readonly Vector3[],
  view: MirrorProjectionView,
  reversed: boolean,
  inverted = false
): Point2D[] | null {
  const feet = projectCanvasParallaxPoint(anchor, view.center, view.zoom, view.focalLength);
  if (!feet) return null;
  const scale = (view.zoom * (view.focalLength ?? getParallaxFocalLength())) / anchor.z;
  const height = Math.abs(source[0].y - source[3].y) * scale * (inverted ? -1 : 1);
  const width = Math.hypot(source[2].x - source[3].x, source[2].z - source[3].z);
  const half = width * scale * (reversed ? -0.5 : 0.5);
  return [
    { x: feet.x - half, y: feet.y - height },
    { x: feet.x + half, y: feet.y - height },
    { x: feet.x + half, y: feet.y },
    { x: feet.x - half, y: feet.y },
  ];
}

/** Keeps billboard width on one side of the mirror when its sampled feet remain in front. */
export function alignMirrorBillboardToAnchorDepth(
  points: readonly Vector3[],
  anchor: Vector3,
  plane: MirrorPlane,
  depthFactor = 1
): Vector3[] | null {
  const normalLength = Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z);
  if (
    points.length !== 4 ||
    ![
      anchor.x,
      anchor.y,
      anchor.z,
      plane.point.x,
      plane.point.y,
      plane.point.z,
      normalLength,
    ].every(Number.isFinite) ||
    normalLength <= MIN_DEPTH
  )
    return null;
  const normal = {
    x: plane.normal.x / normalLength,
    y: plane.normal.y / normalLength,
    z: plane.normal.z / normalLength,
  };
  const anchorDistance =
    (anchor.x - plane.point.x) * normal.x +
    (anchor.y - plane.point.y) * normal.y +
    (anchor.z - plane.point.z) * normal.z;
  const tolerance = getMirrorPolygonTolerance(points);
  if (!Number.isFinite(tolerance) || anchorDistance < -MIN_DEPTH) return null;
  if (
    points.every(
      (point) =>
        (point.x - plane.point.x) * normal.x +
          (point.y - plane.point.y) * normal.y +
          (point.z - plane.point.z) * normal.z >=
        (1 - depthFactor) * anchorDistance - MIN_DEPTH
    )
  ) {
    return points.map((point) => ({ ...point }));
  }
  return points.map((point, index) => {
    const base = points[index === 0 ? 3 : index === 1 ? 2 : index];
    const distance =
      (base.x - plane.point.x) * normal.x +
      (base.y - plane.point.y) * normal.y +
      (base.z - plane.point.z) * normal.z;
    const shift = anchorDistance - distance;
    return {
      x: point.x + shift * normal.x,
      y: point.y + shift * normal.y,
      z: point.z + shift * normal.z,
    };
  });
}

/** Reflects along a chosen 3D direction, keeping the optical plane as the crossing plane. */
export function reflectMirrorPoint(
  point: Vector3,
  plane: MirrorPlane,
  approachAxis?: Vector3,
  depthFactor = 1
): Vector3 | null {
  if (!approachAxis) return reflectPoint(point, plane);
  const axisLength = Math.hypot(approachAxis.x, approachAxis.y, approachAxis.z);
  if (!Number.isFinite(axisLength) || axisLength <= MIN_DEPTH) return null;
  const axis = {
    x: approachAxis.x / axisLength,
    y: approachAxis.y / axisLength,
    z: approachAxis.z / axisLength,
  };
  const normalLength = Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z);
  if (!Number.isFinite(normalLength) || normalLength <= MIN_DEPTH) return null;
  const normal = {
    x: plane.normal.x / normalLength,
    y: plane.normal.y / normalLength,
    z: plane.normal.z / normalLength,
  };
  const denominator = axis.x * normal.x + axis.y * normal.y + axis.z * normal.z;
  if (!Number.isFinite(denominator) || Math.abs(denominator) <= MIN_AXIS_NORMAL_DOT) return null;
  const distance =
    (point.x - plane.point.x) * normal.x +
    (point.y - plane.point.y) * normal.y +
    (point.z - plane.point.z) * normal.z;
  const scale = ((1 + depthFactor) * distance) / denominator;
  const reflected = {
    x: point.x - scale * axis.x,
    y: point.y - scale * axis.y,
    z: point.z - scale * axis.z,
  };
  return [reflected.x, reflected.y, reflected.z].every(Number.isFinite) ? reflected : null;
}

/** Constructs the source billboard facing the reflected observer without mutating its entity. */
export function createMirrorBillboard(
  corners: readonly MirrorFrameCorner[],
  virtualObserver: Vector3,
  widthScale = 1,
  heightScale = 1
): Vector3[] | null {
  if (
    !Array.isArray(corners) ||
    corners.length !== 4 ||
    corners.some((corner) => !corner?.point) ||
    !virtualObserver ||
    ![virtualObserver.x, virtualObserver.y, virtualObserver.z].every(Number.isFinite)
  )
    return null;
  const [tl, tr, br, bl] = corners.map((corner) => corner.point);
  if ([tl, tr, br, bl].some((point) => ![point.x, point.y, point.z].every(Number.isFinite)))
    return null;
  const anchor = { x: (bl.x + br.x) / 2, y: (bl.y + br.y) / 2, z: (bl.z + br.z) / 2 };
  const width = Math.hypot(br.x - bl.x, br.y - bl.y, br.z - bl.z) * widthScale;
  const height = Math.hypot(tl.x - bl.x, tl.y - bl.y, tl.z - bl.z) * heightScale;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const dx = virtualObserver.x - anchor.x;
  const dz = virtualObserver.z - anchor.z;
  const distance = Math.hypot(dx, dz);
  const right = distance > MIN_DEPTH ? { x: -dz / distance, z: dx / distance } : { x: 1, z: 0 };
  const point = (side: number, top: boolean): Vector3 => ({
    x: anchor.x + right.x * width * side,
    y: anchor.y - (top ? height : 0),
    z: anchor.z + right.z * width * side,
  });
  const points = [point(-0.5, true), point(0.5, true), point(0.5, false), point(-0.5, false)];
  return points;
}

/** Keep shared viewport vertices on the common projection and extend free edges
 * along their own lines through the optical plane. */
function getFreeEdgeAxis(
  index: number,
  points: readonly Vector3[],
  viewport: readonly MirrorFrameCorner[],
  plane: MirrorPlane
): Vector3 | undefined {
  const point = points[index];
  const touches = (p: Vector3) => Math.abs(getSignedDistanceToPlane(p, plane) ?? Infinity) < 1e-6;
  if (
    touches(point) ||
    viewport.some(({ point: v }) => Math.hypot(v.x - point.x, v.y - point.y, v.z - point.z) < 1e-6)
  )
    return undefined;
  const neighbors = [points[(index + 3) % 4], points[(index + 1) % 4]].filter(touches);
  if (neighbors.length !== 1) return undefined;
  const origin = neighbors[0];
  return { x: point.x - origin.x, y: point.y - origin.y, z: point.z - origin.z };
}

/** Match the projected width of a wall's far edge by moving its shared
 * endpoint along the viewport reflection ray. The same depth applies to actors. */
export function getEdgeDepthFactor(
  corners: readonly MirrorFrameCorner[],
  viewport: readonly MirrorFrameCorner[],
  plane: MirrorPlane,
  axis: Vector3
): number {
  const points = corners.map(({ point }) => point);
  for (let i = 0; i < 4; i++) {
    const freeAxis = getFreeEdgeAxis(i, points, viewport, plane);
    if (!freeAxis) continue;
    const free = points[i];
    const shared = [points[(i + 1) % 4], points[(i + 3) % 4]].find((p) =>
      viewport.some(({ point: v }) => Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) < 1e-6)
    );
    if (!shared || Math.abs(shared.z - free.z) > 1e-6) continue;
    const target = reflectMirrorPoint(free, plane, freeAxis);
    const full = reflectMirrorPoint(shared, plane, axis);
    if (!target || !full) continue;
    // Intersect the shared endpoint's 3D path with the camera plane x/z = target.x/target.z.
    const start = shared.x * target.z - shared.z * target.x;
    const end = full.x * target.z - full.z * target.x;
    const factor = (2 * start) / (start - end) - 1;
    if (Number.isFinite(factor) && factor > 0) return factor;
  }
  return 1;
}

/**
 * Reflects and projects a source polygon through a plane. The caller owns aperture
 * clipping. Polygons crossing or wholly coplanar with the plane are rejected; a
 * front-side polygon may share a boundary edge with the plane.
 */
export function reflectAndProjectPolygon(
  corners: readonly MirrorFrameCorner[],
  plane: MirrorPlane,
  view: MirrorProjectionView,
  approachAxis?: Vector3,
  billboardAnchor?: MirrorBillboardAnchor,
  edgeViewport?: readonly MirrorFrameCorner[],
  depthFactor = 1,
  clippedQuad = false
): ProjectedMirrorPolygon | null {
  if (
    !Array.isArray(corners) ||
    corners.length < 3 ||
    corners.some((corner) => !corner || typeof corner !== 'object') ||
    !view ||
    ![view.center?.x, view.center?.y, view.zoom].every(Number.isFinite) ||
    view.zoom <= 0
  )
    return null;

  const sourcePoints = corners.map(({ point }) => point);
  const tolerance = getMirrorPolygonTolerance(sourcePoints);
  if (billboardAnchor) {
    if ((getSignedDistanceToPlane(billboardAnchor.source, plane) ?? -Infinity) < -MIN_DEPTH)
      return null;
  } else if (!clippedQuad && !isMirrorPolygonOnFrontSide(sourcePoints, plane)) return null;
  const opticalAnchor = billboardAnchor ? reflectPoint(billboardAnchor.source, plane) : null;
  if (billboardAnchor && !opticalAnchor) return null;

  const points3D: Vector3[] = [];
  const points: Point2D[] = [];
  for (const [index, corner] of corners.entries()) {
    const edgeAxis =
      edgeViewport && corners.length === 4
        ? getFreeEdgeAxis(index, sourcePoints, edgeViewport, plane)
        : undefined;
    const opticalPoint = billboardAnchor ? reflectPoint(corner.point, plane) : null;
    const reflected =
      billboardAnchor && opticalPoint && opticalAnchor
        ? {
            x: billboardAnchor.target.x + opticalPoint.x - opticalAnchor.x,
            y: billboardAnchor.target.y + opticalPoint.y - opticalAnchor.y,
            z: billboardAnchor.target.z + opticalPoint.z - opticalAnchor.z,
          }
        : ((edgeAxis && reflectMirrorPoint(corner.point, plane, edgeAxis)) ??
          reflectMirrorPoint(corner.point, plane, approachAxis, depthFactor));
    if (
      !reflected ||
      ![reflected.x, reflected.y, reflected.z].every(Number.isFinite) ||
      reflected.z <= MIN_DEPTH
    )
      return null;
    const intersection = intersectRayPlane(CAMERA_ORIGIN, reflected, plane);
    const rayLength = Math.hypot(reflected.x, reflected.y, reflected.z);
    if (
      !intersection ||
      !Number.isFinite(rayLength) ||
      !(
        intersection.t > 0 &&
        (clippedQuad || intersection.t <= 1 + tolerance / Math.max(rayLength, MIN_DEPTH))
      )
    )
      return null;
    const screen = projectCanvasParallaxPoint(reflected, view.center, view.zoom, view.focalLength);
    if (!screen) return null;
    points3D.push(reflected);
    points.push(screen);
  }
  return { points3D, points };
}
