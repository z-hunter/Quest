export interface Vector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface MirrorPlane {
  readonly point: Vector3;
  readonly normal: Vector3;
}

export interface RayPlaneIntersection {
  readonly point: Vector3;
  readonly t: number;
}

export type MirrorVertexMap = readonly [number, number, number, number];
type Point2 = { x: number; y: number };

const finitePoint2 = (point: unknown): point is Point2 =>
  typeof point === 'object' &&
  point !== null &&
  Number.isFinite((point as Point2).x) &&
  Number.isFinite((point as Point2).y);

/** Boundary-inclusive point-in-polygon for a simple polygon. */
export function isPointInPolygon2D(point: Point2, polygon: readonly Point2[]): boolean {
  if (
    !finitePoint2(point) ||
    !Array.isArray(polygon) ||
    polygon.length < 3 ||
    polygon.some((p) => !finitePoint2(p))
  )
    return false;
  const scale = polygon.reduce(
    (max, p) => Math.max(max, Math.abs(p.x - point.x), Math.abs(p.y - point.y)),
    0
  );
  if (!Number.isFinite(scale) || scale === 0) return false;
  const epsilon = scale * DEGENERATE_RELATIVE_EPSILON;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const crossValue = (point.x - a.x) * dy - (point.y - a.y) * dx;
    if (
      Math.abs(crossValue) <= epsilon * Math.max(Math.hypot(dx, dy), epsilon) &&
      point.x >= Math.min(a.x, b.x) - epsilon &&
      point.x <= Math.max(a.x, b.x) + epsilon &&
      point.y >= Math.min(a.y, b.y) - epsilon &&
      point.y <= Math.max(a.y, b.y) + epsilon
    )
      return true;
    if (a.y > point.y !== b.y > point.y && point.x < (dx * (point.y - a.y)) / dy + a.x)
      inside = !inside;
  }
  return inside;
}

/** Conservative overlap for two simple polygons, including edge contact and containment. */
export function doPolygonsIntersect2D(a: readonly Point2[], b: readonly Point2[]): boolean {
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    a.length < 3 ||
    b.length < 3 ||
    a.some((p) => !finitePoint2(p)) ||
    b.some((p) => !finitePoint2(p))
  )
    return false;
  // Translate before scaling: scaling absolute coordinates makes small polygons
  // at a large world offset appear degenerate. Reject unrepresentable extents.
  const origin = a[0];
  const all = [...a, ...b];
  const relative = all.map(({ x, y }) => ({ x: x - origin.x, y: y - origin.y }));
  const scale = relative.reduce((max, p) => Math.max(max, Math.abs(p.x), Math.abs(p.y)), 0);
  if (!Number.isFinite(scale) || scale === 0) return false;
  const normalized = relative.map(({ x, y }) => ({ x: x / scale, y: y / scale }));
  const split = a.length;
  const pa = normalized.slice(0, split);
  const pb = normalized.slice(split);
  const epsilon = DEGENERATE_RELATIVE_EPSILON;
  const orient = (p: Point2, q: Point2, r: Point2) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p: Point2, q: Point2, r: Point2) =>
    q.x >= Math.min(p.x, r.x) - epsilon &&
    q.x <= Math.max(p.x, r.x) + epsilon &&
    q.y >= Math.min(p.y, r.y) - epsilon &&
    q.y <= Math.max(p.y, r.y) + epsilon;
  for (let i = 0; i < pa.length; i++)
    for (let j = 0; j < pb.length; j++) {
      const p = pa[i],
        q = pa[(i + 1) % pa.length],
        r = pb[j],
        s = pb[(j + 1) % pb.length];
      const o1 = orient(p, q, r),
        o2 = orient(p, q, s),
        o3 = orient(r, s, p),
        o4 = orient(r, s, q);
      if (
        ((o1 > epsilon && o2 < -epsilon) || (o1 < -epsilon && o2 > epsilon)) &&
        ((o3 > epsilon && o4 < -epsilon) || (o3 < -epsilon && o4 > epsilon))
      )
        return true;
      if (
        (Math.abs(o1) <= epsilon && onSegment(p, r, q)) ||
        (Math.abs(o2) <= epsilon && onSegment(p, s, q)) ||
        (Math.abs(o3) <= epsilon && onSegment(r, p, s)) ||
        (Math.abs(o4) <= epsilon && onSegment(r, q, s))
      )
        return true;
    }
  // Use normalized coordinates for containment too, so boundary tolerances
  // remain meaningful when coordinates have a large common offset.
  return isPointInPolygon2D(pa[0], pb) || isPointInPolygon2D(pb[0], pa);
}

const DEGENERATE_RELATIVE_EPSILON = 1e-10;
const MAX_PLANE_DEVIATION_RATIO = 0.005;
const GRAZING_RELATIVE_EPSILON = 1e-8;
const JACOBI_EPSILON = 1e-14;
const JACOBI_MAX_ROTATIONS = 18;

const isFiniteVector = (v: unknown): v is Vector3 =>
  typeof v === 'object' &&
  v !== null &&
  Number.isFinite((v as Vector3).x) &&
  Number.isFinite((v as Vector3).y) &&
  Number.isFinite((v as Vector3).z);
const subtract = (a: Vector3, b: Vector3): Vector3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});
const addScaled = (a: Vector3, b: Vector3, scale: number): Vector3 => ({
  x: a.x + b.x * scale,
  y: a.y + b.y * scale,
  z: a.z + b.z * scale,
});
const dot = (a: Vector3, b: Vector3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vector3, b: Vector3): Vector3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const length = (v: Vector3) => Math.hypot(v.x, v.y, v.z);

/** A floor or ceiling mirror can see walls without touching its viewport.
 * Prefer a shared seam, then the widest separation for a stable intersection. */
export function getWallConvergenceAxis(
  quads: readonly Vector3[][],
  plane: MirrorPlane
): Vector3 | undefined {
  const rays: Vector3[] = [];
  let seam: Vector3 | undefined;
  for (const quad of quads) {
    for (let i = 0; i < quad.length; i++) {
      const a = quad[i];
      const b = quad[(i + 1) % quad.length];
      const span = length(subtract(b, a));
      const da = getSignedDistanceToPlane(a, plane);
      const db = getSignedDistanceToPlane(b, plane);
      if (
        da === null ||
        db === null ||
        Math.abs(da - db) < span * 0.85 ||
        Math.min(Math.abs(da), Math.abs(db)) > span * 0.1
      )
        continue;
      const ray = cross(a, b);
      const magnitude = length(ray);
      if (!magnitude) continue;
      const unit = scaleVector(ray, 1 / magnitude);
      if (rays.some((previous) => Math.abs(dot(previous, unit)) > 0.999999)) seam ??= unit;
      rays.push(unit);
    }
  }
  let best: Vector3 | undefined;
  let separation = 0;
  for (const first of seam ? [seam] : rays) {
    for (const second of rays) {
      const axis = cross(first, second);
      const size = length(axis);
      if (size > separation && Math.abs(dot(axis, plane.normal)) > size * 0.85) {
        best = axis;
        separation = size;
      }
    }
  }
  return best;
}

/** Intersection of the two planes through the camera and the side edges.
 *  A direction also represents a vanishing point at infinity. */
export function getEdgeConvergenceAxis(
  points: readonly Vector3[],
  plane: MirrorPlane
): Vector3 | undefined {
  const distances = points.map((point) => getSignedDistanceToPlane(point, plane));
  const tolerance = Math.max(...distances.map((d) => Math.abs(d ?? 0))) * 1e-6;
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    if (
      Math.abs(distances[i] ?? Infinity) > tolerance ||
      Math.abs(distances[next] ?? Infinity) > tolerance
    )
      continue;
    const first = cross(points[i], points[(i + 3) % 4]);
    const second = cross(points[next], points[(i + 2) % 4]);
    const axis = cross(first, second);
    if (length(axis) <= length(first) * length(second) * 1e-8) return undefined;
    const alignment = Math.abs(dot(axis, plane.normal)) / (length(axis) * length(plane.normal));
    return alignment > 0.05 ? axis : undefined;
  }
  return undefined;
}
const scaleVector = (v: Vector3, scale: number): Vector3 => ({
  x: v.x * scale,
  y: v.y * scale,
  z: v.z * scale,
});

function normalizedPlane(plane: MirrorPlane): MirrorPlane | null {
  if (!plane || !isFiniteVector(plane.point) || !isFiniteVector(plane.normal)) return null;
  const normalLength = length(plane.normal);
  if (!Number.isFinite(normalLength) || normalLength <= DEGENERATE_RELATIVE_EPSILON) return null;
  return { point: plane.point, normal: scaleVector(plane.normal, 1 / normalLength) };
}

function projectToPlane2D(points: readonly Vector3[], normal: Vector3) {
  const ax = Math.abs(normal.x);
  const ay = Math.abs(normal.y);
  const az = Math.abs(normal.z);
  if (ax >= ay && ax >= az) return points.map(({ y, z }) => ({ x: y, y: z }));
  if (ay >= az) return points.map(({ x, z }) => ({ x, y: z }));
  return points.map(({ x, y }) => ({ x, y }));
}

function segmentsIntersect(
  a: Point2,
  b: Point2,
  c: Point2,
  d: Point2,
  areaEpsilon: number,
  lengthEpsilon: number
) {
  const orientation = (p: Point2, q: Point2, r: Point2) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p: Point2, q: Point2, r: Point2) =>
    q.x >= Math.min(p.x, r.x) - lengthEpsilon &&
    q.x <= Math.max(p.x, r.x) + lengthEpsilon &&
    q.y >= Math.min(p.y, r.y) - lengthEpsilon &&
    q.y <= Math.max(p.y, r.y) + lengthEpsilon;
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (
    ((o1 > areaEpsilon && o2 < -areaEpsilon) || (o1 < -areaEpsilon && o2 > areaEpsilon)) &&
    ((o3 > areaEpsilon && o4 < -areaEpsilon) || (o3 < -areaEpsilon && o4 > areaEpsilon))
  )
    return true;
  return (
    (Math.abs(o1) <= areaEpsilon && onSegment(a, c, b)) ||
    (Math.abs(o2) <= areaEpsilon && onSegment(a, d, b)) ||
    (Math.abs(o3) <= areaEpsilon && onSegment(c, a, d)) ||
    (Math.abs(o4) <= areaEpsilon && onSegment(c, b, d))
  );
}

function leastSquaresNormal(points: readonly Vector3[]): Vector3 | null {
  const covariance = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const point of points) {
    const values = [point.x, point.y, point.z];
    for (let row = 0; row < 3; row++) {
      for (let col = row; col < 3; col++) {
        covariance[row][col] += values[row] * values[col];
      }
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let col = row + 1; col < 3; col++) covariance[col][row] = covariance[row][col];
  }
  if (covariance.some((row) => row.some((value) => !Number.isFinite(value)))) return null;

  const eigenvectors = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const trace = covariance[0][0] + covariance[1][1] + covariance[2][2];
  const convergenceThreshold = JACOBI_EPSILON * Math.max(1, trace);
  let converged = false;
  for (let rotation = 0; rotation < JACOBI_MAX_ROTATIONS; rotation++) {
    let p = 0;
    let q = 1;
    if (Math.abs(covariance[0][2]) > Math.abs(covariance[p][q])) [p, q] = [0, 2];
    if (Math.abs(covariance[1][2]) > Math.abs(covariance[p][q])) [p, q] = [1, 2];
    const offDiagonal = covariance[p][q];
    if (Math.abs(offDiagonal) <= convergenceThreshold) {
      converged = true;
      break;
    }

    const tau = (covariance[q][q] - covariance[p][p]) / (2 * offDiagonal);
    const t = tau === 0 ? 1 : Math.sign(tau) / (Math.abs(tau) + Math.hypot(1, tau));
    const cosine = 1 / Math.hypot(1, t);
    const sine = t * cosine;
    const pp = covariance[p][p];
    const qq = covariance[q][q];
    covariance[p][p] = pp - t * offDiagonal;
    covariance[q][q] = qq + t * offDiagonal;
    covariance[p][q] = 0;
    covariance[q][p] = 0;

    for (let k = 0; k < 3; k++) {
      if (k === p || k === q) continue;
      const kp = covariance[k][p];
      const kq = covariance[k][q];
      covariance[k][p] = covariance[p][k] = cosine * kp - sine * kq;
      covariance[k][q] = covariance[q][k] = sine * kp + cosine * kq;
    }
    for (let k = 0; k < 3; k++) {
      const vp = eigenvectors[k][p];
      const vq = eigenvectors[k][q];
      eigenvectors[k][p] = cosine * vp - sine * vq;
      eigenvectors[k][q] = sine * vp + cosine * vq;
    }
  }
  if (!converged) return null;

  const eigenvalues = [0, 1, 2]
    .map((index) => ({ index, value: covariance[index][index] }))
    .sort((a, b) => a.value - b.value);
  if (
    eigenvalues.some(({ value }) => !Number.isFinite(value)) ||
    eigenvalues[1].value <= DEGENERATE_RELATIVE_EPSILON
  )
    return null;
  const smallestIndex = eigenvalues[0].index;
  const normal = {
    x: eigenvectors[0][smallestIndex],
    y: eigenvectors[1][smallestIndex],
    z: eigenvectors[2][smallestIndex],
  };
  const normalLength = length(normal);
  return Number.isFinite(normalLength) && normalLength > 0
    ? scaleVector(normal, 1 / normalLength)
    : null;
}

/**
 * Builds a least-squares plane from ordered Quad corners. Quads with maximum
 * deviation above 0.5% of their diagonal are unsupported.
 */
export function createMirrorPlane(
  corners: readonly Vector3[],
  viewer: Vector3 = { x: 0, y: 0, z: 0 }
): MirrorPlane | null {
  if (
    !Array.isArray(corners) ||
    corners.length !== 4 ||
    !isFiniteVector(viewer) ||
    corners.some((point) => !isFiniteVector(point))
  )
    return null;

  let scale = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const edgeLength = length(subtract(corners[i], corners[j]));
      if (!Number.isFinite(edgeLength)) return null;
      scale = Math.max(scale, edgeLength);
    }
  }
  if (scale <= 0) return null;
  const lengthEpsilon = scale * DEGENERATE_RELATIVE_EPSILON;
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      if (length(subtract(corners[i], corners[j])) <= lengthEpsilon) return null;
    }
  }

  const center = corners.reduce(
    (sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4, z: sum.z + point.z / 4 }),
    { x: 0, y: 0, z: 0 }
  );
  if (!isFiniteVector(center)) return null;
  const centered = corners.map((point) => scaleVector(subtract(point, center), 1 / scale));
  if (centered.some((point) => !isFiniteVector(point))) return null;

  const polygonAreaVector = centered.reduce(
    (sum, point, index) => {
      const edgeCross = cross(point, centered[(index + 1) % 4]);
      return { x: sum.x + edgeCross.x, y: sum.y + edgeCross.y, z: sum.z + edgeCross.z };
    },
    { x: 0, y: 0, z: 0 }
  );
  if (
    !isFiniteVector(polygonAreaVector) ||
    length(polygonAreaVector) <= DEGENERATE_RELATIVE_EPSILON
  )
    return null;
  const fittedNormal = leastSquaresNormal(centered);
  if (!fittedNormal) return null;
  let normal =
    dot(fittedNormal, polygonAreaVector) < 0 ? scaleVector(fittedNormal, -1) : fittedNormal;

  if (
    centered.some((point) => {
      const deviation = dot(point, normal);
      return !Number.isFinite(deviation) || Math.abs(deviation) > MAX_PLANE_DEVIATION_RATIO;
    })
  )
    return null;

  const areaEpsilon = DEGENERATE_RELATIVE_EPSILON;
  const projectedLengthEpsilon = DEGENERATE_RELATIVE_EPSILON;
  const projected = projectToPlane2D(centered, normal);
  if (
    segmentsIntersect(
      projected[0],
      projected[1],
      projected[2],
      projected[3],
      areaEpsilon,
      projectedLengthEpsilon
    ) ||
    segmentsIntersect(
      projected[1],
      projected[2],
      projected[3],
      projected[0],
      areaEpsilon,
      projectedLengthEpsilon
    )
  )
    return null;

  const viewerSide = dot(subtract(viewer, center), normal);
  if (!Number.isFinite(viewerSide)) return null;
  if (viewerSide < -scale * GRAZING_RELATIVE_EPSILON) normal = scaleVector(normal, -1);
  return { point: center, normal };
}

export function getSignedDistanceToPlane(point: Vector3, plane: MirrorPlane): number | null {
  const normalized = normalizedPlane(plane);
  if (!normalized || !isFiniteVector(point)) return null;
  const distance = dot(subtract(point, normalized.point), normalized.normal);
  return Number.isFinite(distance) ? distance : null;
}

export function reflectPoint(point: Vector3, plane: MirrorPlane): Vector3 | null {
  const normalized = normalizedPlane(plane);
  if (!normalized || !isFiniteVector(point)) return null;
  const distance = dot(subtract(point, normalized.point), normalized.normal);
  const reflected = addScaled(point, normalized.normal, -2 * distance);
  return isFiniteVector(reflected) ? reflected : null;
}

export function reflectVector(vector: Vector3, plane: MirrorPlane): Vector3 | null {
  const normalized = normalizedPlane(plane);
  if (!normalized || !isFiniteVector(vector)) return null;
  const reflected = addScaled(vector, normalized.normal, -2 * dot(vector, normalized.normal));
  return isFiniteVector(reflected) ? reflected : null;
}

export function isValidMirrorVertexMap(mapping: readonly number[]): mapping is MirrorVertexMap {
  if (
    !Array.isArray(mapping) ||
    mapping.length !== 4 ||
    mapping.some((index) => !Number.isInteger(index) || index < 0 || index > 3) ||
    new Set(mapping).size !== 4
  )
    return false;
  const step = (mapping[1] - mapping[0] + 4) % 4;
  return (
    (step === 1 || step === 3) && mapping.every((index, i) => index === (mapping[0] + step * i) % 4)
  );
}

/** Returns the nearest forward intersection; callers can enforce an upper t bound for a segment. */
export function intersectRayPlane(
  origin: Vector3,
  direction: Vector3,
  plane: MirrorPlane
): RayPlaneIntersection | null {
  const normalized = normalizedPlane(plane);
  if (!normalized || !isFiniteVector(origin) || !isFiniteVector(direction)) return null;
  const directionLength = length(direction);
  if (!Number.isFinite(directionLength) || directionLength <= DEGENERATE_RELATIVE_EPSILON)
    return null;
  const denominator = dot(direction, normalized.normal);
  if (
    !Number.isFinite(denominator) ||
    Math.abs(denominator) <= directionLength * DEGENERATE_RELATIVE_EPSILON
  )
    return null;
  const numerator = dot(subtract(normalized.point, origin), normalized.normal);
  if (!Number.isFinite(numerator)) return null;
  const t = numerator / denominator;
  if (!Number.isFinite(t) || t < 0) return null;
  const point = addScaled(origin, direction, t);
  return isFiniteVector(point) ? { point, t } : null;
}
