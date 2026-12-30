import { Entity } from '../entities/Entity';
import type { Scene } from '../scene/Scene';
import {
  createMirrorPlane,
  getSignedDistanceToPlane,
  intersectRayPlane,
  type MirrorPlane,
} from '../utils/MirrorMath';
import { getMirrorPolygonTolerance } from './MirrorPlaneSide';
import { QuadObject } from '../entities/QuadObject';
import {
  unprojectCanvasParallaxPoint,
  type Parallax3DPoint,
  type Point2D,
} from '../utils/Parallax';

/** Values captured once from the main logical canvas and camera for a render frame. */
export interface MirrorFrameView {
  center: Point2D;
  camera: Point2D;
  zoom: number;
}

export interface MirrorFrameCorner {
  screen: Point2D;
  p: number;
  point: Parallax3DPoint;
}

/** Captures the same four corners that the main pass draws, without changing scene state. */
export function captureMirrorFrameCorners(
  entity: Entity,
  view: MirrorFrameView
): MirrorFrameCorner[] | null {
  const globalP = entity.parallax ?? 1;
  if (
    ![view.center.x, view.center.y, view.camera.x, view.camera.y, view.zoom, globalP].every(
      Number.isFinite
    ) ||
    view.zoom <= 0 ||
    globalP <= 0 ||
    (entity as Entity & { __box3dSurfaceAnchor?: unknown }).__box3dSurfaceAnchor
  )
    return null;

  let vertices: Array<{ x: number; y: number; p: number }>;
  if (entity instanceof QuadObject) {
    const camera = entity.scene?.camera;
    if (
      camera &&
      (camera.x !== view.camera.x || camera.y !== view.camera.y || camera.zoom !== view.zoom)
    )
      return null;
    const projected = entity.getProjectedVisualVertices();
    if (!projected) return null;
    vertices = projected;
  } else {
    const { width, height } = entity.getRenderedSize();
    if (![entity.x, entity.y, width, height].every(Number.isFinite) || width <= 0 || height <= 0)
      return null;
    vertices = [
      { x: entity.x - width / 2, y: entity.y - height, p: globalP },
      { x: entity.x + width / 2, y: entity.y - height, p: globalP },
      { x: entity.x + width / 2, y: entity.y, p: globalP },
      { x: entity.x - width / 2, y: entity.y, p: globalP },
    ];
  }

  const corners: MirrorFrameCorner[] = [];
  for (const vertex of vertices) {
    const screen = {
      x: view.center.x + view.zoom * (vertex.x - view.camera.x * globalP),
      y: view.center.y + view.zoom * (vertex.y - view.camera.y * globalP),
    };
    const point = unprojectCanvasParallaxPoint({ ...screen, p: vertex.p }, view.center, view.zoom);
    if (!point) return null;
    corners.push({ screen, p: vertex.p, point });
  }
  return corners;
}

/** Match the reflected feet to the rendered surface without changing the walking depth. */
export function alignMirrorFeet(
  scene: Scene,
  entity: Entity,
  corners: readonly MirrorFrameCorner[],
  view: MirrorFrameView,
  plane: MirrorPlane,
  reflectionAxis = plane.normal
): readonly MirrorFrameCorner[] {
  if (entity.spatial?.relation !== 'on' || !entity.spatial.parentNodeId) return corners;
  const support = scene.getObjectByName(entity.spatial.parentNodeId);
  if (!(support instanceof QuadObject) || support.disabled) return corners;
  const surface = captureMirrorFrameCorners(support, view);
  if (!surface) return corners;

  const right = corners[2].screen;
  const left = corners[3].screen;
  const x = (right.x + left.x) / 2;
  const y = (right.y + left.y) / 2;
  const a = surface[0];
  for (const index of [1, 2]) {
    const b = surface[index];
    const c = surface[index + 1];
    const bx = b.screen.x - a.screen.x;
    const by = b.screen.y - a.screen.y;
    const cx = c.screen.x - a.screen.x;
    const cy = c.screen.y - a.screen.y;
    const area = bx * cy - by * cx;
    if (Math.abs(area) < 1e-8) continue;
    const u = ((x - a.screen.x) * cy - (y - a.screen.y) * cx) / area;
    const v = (bx * (y - a.screen.y) - by * (x - a.screen.x)) / area;
    const w = 1 - u - v;
    if (Math.min(u, v, w) < -1e-6) continue;

    // P is proportional to inverse depth, which is linear on a projected triangle.
    const p = w * a.p + u * b.p + v * c.p;
    let target = unprojectCanvasParallaxPoint({ x, y, p }, view.center, view.zoom);
    if (!target) return corners;
    const planeNormal = plane.normal;
    const gap = getSignedDistanceToPlane(target, plane);
    if (gap !== null && gap < 0) {
      const points = surface.map(({ point }) => point);
      const supportPlane = createMirrorPlane(points);
      const normal = supportPlane?.normal;
      const alignment =
        normal &&
        Math.abs(normal.x * planeNormal.x + normal.y * planeNormal.y + normal.z * planeNormal.z);
      // Allow a thin surface offset, but never pull a sprite through a perpendicular wall.
      if (alignment && alignment >= 0.98 && -gap <= 10 * getMirrorPolygonTolerance(points)) {
        target = intersectRayPlane({ x: 0, y: 0, z: 0 }, target, plane)?.point ?? target;
      }
    }
    const br = corners[2].point;
    const bl = corners[3].point;
    const controller = support.components.find((c) => c.type === 'Depth scaling controller');
    let size = 1;
    if (controller && !entity.ignoreScaling && entity.scale > 0) {
      // The approach axis can run across the floor even when the carrier faces the camera.
      const reference = (controller.min ?? 0.5) * entity.modelScale * entity.subsceneItemScale;
      const length = Math.hypot(reflectionAxis.x, reflectionAxis.y, reflectionAxis.z);
      const depthWeight = length > 0 ? Math.abs(reflectionAxis.z) / length : 0;
      const scale = entity.scale + (reference - entity.scale) * depthWeight;
      if (scale > 0) size = (scale / entity.scale) * (target.z / br.z);
    }
    return corners.map((corner) => ({
      ...corner,
      point: {
        x: target.x + (corner.point.x - (br.x + bl.x) / 2) * size,
        y: target.y + (corner.point.y - (br.y + bl.y) / 2) * size,
        z: target.z,
      },
    }));
  }
  return corners;
}
