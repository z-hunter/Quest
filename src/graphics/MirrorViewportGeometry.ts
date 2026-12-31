import {
  createMirrorPlane,
  doPolygonsIntersect2D,
  isValidMirrorVertexMap,
  type Vector3,
} from '../utils/MirrorMath';
import type { MirrorFrameCorner } from './MirrorFrame';

export interface MirrorViewportFrame {
  origin: Vector3;
  axisU: Vector3;
  axisV: Vector3;
  polygon: ReadonlyArray<{ x: number; y: number }>;
}

const dot = (a: Vector3, b: Vector3) => a.x * b.x + a.y * b.y + a.z * b.z;
const subtract = (a: Vector3, b: Vector3): Vector3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});

/** Local axes describe the authored selection region, not the optical mirror plane. */
export function createMirrorViewportFrame(
  corners: readonly MirrorFrameCorner[],
  vertexMap: readonly number[]
): MirrorViewportFrame | null {
  if (!Array.isArray(corners) || corners.length !== 4 || !isValidMirrorVertexMap(vertexMap))
    return null;
  if (corners.some((corner) => !corner || !corner.point)) return null;
  const points = corners.map((corner) => corner.point);
  const plane = createMirrorPlane(points);
  if (!plane) return null;
  const origin = points[vertexMap[0]];
  const edge = subtract(points[vertexMap[1]], origin);
  const normalComponent = dot(edge, plane.normal);
  const tangent = {
    x: edge.x - normalComponent * plane.normal.x,
    y: edge.y - normalComponent * plane.normal.y,
    z: edge.z - normalComponent * plane.normal.z,
  };
  const length = Math.hypot(tangent.x, tangent.y, tangent.z);
  if (!Number.isFinite(length) || length <= 0) return null;
  const axisU = { x: tangent.x / length, y: tangent.y / length, z: tangent.z / length };
  const axisV = {
    x: plane.normal.y * axisU.z - plane.normal.z * axisU.y,
    y: plane.normal.z * axisU.x - plane.normal.x * axisU.z,
    z: plane.normal.x * axisU.y - plane.normal.y * axisU.x,
  };
  const project = (point: Vector3) => {
    const relative = subtract(point, origin);
    return { x: dot(relative, axisU), y: dot(relative, axisV) };
  };
  return { origin: { ...origin }, axisU, axisV, polygon: points.map(project) };
}

/** Orthographic projection is unbounded along the viewport normal by design. */
export function overlapsMirrorViewport(
  viewport: MirrorViewportFrame,
  points: readonly Vector3[],
  padding = 0
): boolean {
  if (!viewport || !Array.isArray(points) || points.length < 3) return false;
  const projected = points.map((point) => {
    if (!point) return { x: NaN, y: NaN };
    const relative = subtract(point, viewport.origin);
    return { x: dot(relative, viewport.axisU), y: dot(relative, viewport.axisV) };
  });
  if (projected.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) return false;
  const margin = Number.isFinite(padding) && padding > 0 ? padding : 0;
  const minX = Math.min(...projected.map(({ x }) => x)) - margin;
  const maxX = Math.max(...projected.map(({ x }) => x)) + margin;
  const minY = Math.min(...projected.map(({ y }) => y)) - margin;
  const maxY = Math.max(...projected.map(({ y }) => y)) + margin;
  return doPolygonsIntersect2D(viewport.polygon, [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ]);
}

export function getMirrorViewportEdgePadding(
  viewport: MirrorViewportFrame,
  fraction: number
): number {
  if (!viewport || !Number.isFinite(fraction) || fraction <= 0) return 0;
  let longestEdge = 0;
  for (let index = 0; index < viewport.polygon.length; index++) {
    const point = viewport.polygon[index];
    const next = viewport.polygon[(index + 1) % viewport.polygon.length];
    longestEdge = Math.max(longestEdge, Math.hypot(next.x - point.x, next.y - point.y));
  }
  return longestEdge * fraction;
}
