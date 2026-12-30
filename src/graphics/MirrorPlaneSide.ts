import { getSignedDistanceToPlane, type MirrorPlane, type Vector3 } from '../utils/MirrorMath';

const COPLANAR_RELATIVE_EPSILON = 0.005;

/** Keep the original Quad for texture mapping and clip only its visible area. */
export function clipMirrorQuad(
  points: readonly Vector3[],
  plane: MirrorPlane,
  projected = points
): Vector3[] {
  const distances = points.map((point) => getSignedDistanceToPlane(point, plane) ?? NaN);
  const tolerance = getMirrorPolygonTolerance(points);
  if (!distances.every(Number.isFinite) || !distances.some((d) => d > tolerance)) return [];
  const clipped: Vector3[] = [];
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    const a = projected[i];
    const b = projected[j];
    if (distances[i] >= 0) clipped.push(a);
    if (distances[i] * distances[j] >= 0) continue;
    const t = distances[i] / (distances[i] - distances[j]);
    clipped.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    });
  }
  return clipped;
}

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
