import type { MirrorFrameCorner } from './MirrorFrame';
import type { MirrorPlane, Vector3 } from '../utils/MirrorMath';
import { intersectRayPlane, reflectPoint } from '../utils/MirrorMath';
import { projectCanvasParallaxPoint, type Point2D } from '../utils/Parallax';
import { getMirrorPolygonTolerance, isMirrorPolygonOnFrontSide } from './MirrorPlaneSide';

const CAMERA_ORIGIN: Vector3 = { x: 0, y: 0, z: 0 };
const MIN_DEPTH = 1e-6;
const MIN_AXIS_NORMAL_DOT = 0.05;

export interface MirrorProjectionView {
  readonly center: Point2D;
  readonly zoom: number;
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

/** Corrects radial projection width while keeping the reflected feet and vertical extent. */
export function preserveProjectedBillboardAspect(
  points: readonly Point2D[],
  source: readonly Vector3[]
): Point2D[] | null {
  if (points.length !== 4 || source.length !== 4) return null;
  const length3 = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const sourceWidth = (length3(source[0], source[1]) + length3(source[3], source[2])) / 2;
  const sourceHeight = (length3(source[0], source[3]) + length3(source[1], source[2])) / 2;
  const width = (Math.abs(points[0].x - points[1].x) + Math.abs(points[3].x - points[2].x)) / 2;
  const height = (Math.abs(points[0].y - points[3].y) + Math.abs(points[1].y - points[2].y)) / 2;
  const targetWidth = height * (sourceWidth / sourceHeight);
  const scale = targetWidth / width;
  if (
    ![sourceWidth, sourceHeight, width, height, scale].every(Number.isFinite) ||
    sourceWidth <= MIN_DEPTH ||
    sourceHeight <= MIN_DEPTH ||
    width <= MIN_DEPTH ||
    height <= MIN_DEPTH ||
    scale < 0.5 ||
    scale > 2
  )
    return null;
  return [
    {
      x: (points[0].x + points[1].x) / 2 + ((points[0].x - points[1].x) * scale) / 2,
      y: points[0].y,
    },
    {
      x: (points[0].x + points[1].x) / 2 - ((points[0].x - points[1].x) * scale) / 2,
      y: points[1].y,
    },
    {
      x: (points[2].x + points[3].x) / 2 + ((points[2].x - points[3].x) * scale) / 2,
      y: points[2].y,
    },
    {
      x: (points[2].x + points[3].x) / 2 - ((points[2].x - points[3].x) * scale) / 2,
      y: points[3].y,
    },
  ];
}

/** Keeps billboard width on one side of the mirror when its sampled feet remain in front. */
export function alignMirrorBillboardToAnchorDepth(
  points: readonly Vector3[],
  anchor: Vector3,
  plane: MirrorPlane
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
  if (!Number.isFinite(tolerance) || anchorDistance <= tolerance) return null;
  if (
    points.every(
      (point) =>
        (point.x - plane.point.x) * normal.x +
          (point.y - plane.point.y) * normal.y +
          (point.z - plane.point.z) * normal.z >=
        -tolerance
    )
  ) {
    return points.map((point) => ({ ...point }));
  }
  return points.map((point) => {
    const distance =
      (point.x - plane.point.x) * normal.x +
      (point.y - plane.point.y) * normal.y +
      (point.z - plane.point.z) * normal.z;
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
  approachAxis?: Vector3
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
  const scale = (2 * distance) / denominator;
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
  billboardAnchor?: MirrorBillboardAnchor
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
  if (!isMirrorPolygonOnFrontSide(sourcePoints, plane)) return null;
  const opticalAnchor = billboardAnchor ? reflectPoint(billboardAnchor.source, plane) : null;
  if (billboardAnchor && !opticalAnchor) return null;

  const points3D: Vector3[] = [];
  const points: Point2D[] = [];
  for (const corner of corners) {
    const opticalPoint = billboardAnchor ? reflectPoint(corner.point, plane) : null;
    const reflected =
      billboardAnchor && opticalPoint && opticalAnchor
        ? {
            x: billboardAnchor.target.x + opticalPoint.x - opticalAnchor.x,
            y: billboardAnchor.target.y + opticalPoint.y - opticalAnchor.y,
            z: billboardAnchor.target.z + opticalPoint.z - opticalAnchor.z,
          }
        : reflectMirrorPoint(corner.point, plane, approachAxis);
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
      !(intersection.t > 0 && intersection.t <= 1 + tolerance / Math.max(rayLength, MIN_DEPTH))
    )
      return null;
    const screen = projectCanvasParallaxPoint(reflected, view.center, view.zoom);
    if (!screen) return null;
    points3D.push(reflected);
    points.push(screen);
  }
  return { points3D, points };
}
