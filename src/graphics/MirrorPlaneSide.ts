import { getSignedDistanceToPlane, type MirrorPlane, type Vector3 } from '../utils/MirrorMath';

const COPLANAR_RELATIVE_EPSILON = 0.005;

/** Treats touching front faces as visible while rejecting back and coplanar faces. */
export function isMirrorPolygonOnFrontSide(
  points: readonly Vector3[],
  plane: MirrorPlane
): boolean {
  if (!Array.isArray(points) || points.length < 3) return false;
  const distances = points.map((point) => getSignedDistanceToPlane(point, plane));
  const tolerance = getMirrorPolygonTolerance(points);
  return (
    Number.isFinite(tolerance) &&
    !distances.some((distance) => distance === null || distance < -tolerance) &&
    !distances.every((distance) => distance !== null && Math.abs(distance) <= tolerance)
  );
}

export function getMirrorPolygonTolerance(points: readonly Vector3[]): number {
  if (!Array.isArray(points) || points.length < 3) return 0;
  let scale = 0;
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    const next = points[(index + 1) % points.length];
    scale = Math.max(scale, Math.hypot(point.x - next.x, point.y - next.y, point.z - next.z));
  }
  return scale * COPLANAR_RELATIVE_EPSILON;
}
