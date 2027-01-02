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
  BOX3D_FACE_UV_VERTICES,
  BOX3D_FACE_VERTICES,
  getBox3DProjectionFocal,
  projectBox3DPoint,
} from '../entities/Box3DObject';
import {
  getParallaxFocalLength,
  unprojectCanvasParallaxPoint,
  type Parallax3DPoint,
  type Point2D,
} from '../utils/Parallax';

/** Values captured once from the main logical canvas and camera for a render frame. */
export interface MirrorFrameView {
  center: Point2D;
  camera: Point2D;
  zoom: number;
  focalLength?: number;
}

export interface MirrorFrameCorner {
  screen: Point2D;
  p: number;
  point: Parallax3DPoint;
}

/** Returns null when Box3D orthographic projection hides the depth needed by Mirror geometry. */
export function getMirrorFrameFocalLength(host: Entity, scene: Scene): number | null {
  if (
    host instanceof QuadObject &&
    (host.box3dCameraProjected || host.box3dWorldVertices || host.box3dFaceIndex !== undefined)
  ) {
    const perspective =
      Number.isFinite(scene.box3dPerspective) && scene.box3dPerspective >= 0
        ? scene.box3dPerspective
        : 1;
    // Box3D projection uses p = Fbox / (Fbox + perspective * z). Using
    // Fframe = Fbox / perspective in the shared parallax frame preserves the
    // physical Z scale while reproducing the exact Box3D screen projection.
    return perspective > 0
      ? getBox3DProjectionFocal(scene.camera, scene.opticalZoom) / perspective
      : null;
  }
  return getParallaxFocalLength();
}

/** Captures the same four corners that the main pass draws, without changing scene state. */
export function captureMirrorFrameCorners(
  entity: Entity,
  view: MirrorFrameView,
  scene: Scene | undefined = entity.scene as Scene | undefined
): MirrorFrameCorner[] | null {
  const focalLength = view.focalLength ?? getParallaxFocalLength();
  if (
    entity instanceof QuadObject &&
    (entity.box3dCameraProjected ||
      entity.box3dWorldVertices ||
      entity.box3dFaceIndex !== undefined)
  )
    return captureBox3DMirrorFrameCorners(entity, scene, view);
  const globalP = entity.parallax ?? 1;
  if (
    ![
      view.center.x,
      view.center.y,
      view.camera.x,
      view.camera.y,
      view.zoom,
      globalP,
      focalLength,
    ].every(Number.isFinite) ||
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
    const point = unprojectCanvasParallaxPoint(
      { ...screen, p: vertex.p },
      view.center,
      view.zoom,
      focalLength
    );
    if (!point) return null;
    corners.push({ screen, p: vertex.p, point });
  }
  return corners;
}

/** Captures a Box3D face in the same pseudo-depth frame used by ordinary Mirror geometry. */
export function captureBox3DMirrorFrameCorners(
  host: QuadObject,
  scene: Scene | undefined,
  view: MirrorFrameView
): MirrorFrameCorner[] | null {
  const physical = host.box3dWorldVertices;
  if (
    !scene ||
    !Array.isArray(physical) ||
    physical.length !== 4 ||
    !Number.isInteger(host.box3dFaceIndex) ||
    host.box3dHidden ||
    host.disabled ||
    host.visible === false ||
    scene.camera.x !== view.camera.x ||
    scene.camera.y !== view.camera.y ||
    scene.camera.zoom !== view.zoom
  )
    return null;
  const perspective =
    Number.isFinite(scene.box3dPerspective) && scene.box3dPerspective >= 0
      ? scene.box3dPerspective
      : 1;
  if (perspective <= 0) return null;
  const focal = getBox3DProjectionFocal(scene.camera, scene.opticalZoom);
  const frameFocal = view.focalLength ?? focal / perspective;
  const faceIndices = BOX3D_FACE_VERTICES[host.box3dFaceIndex!];
  const uvIndices = BOX3D_FACE_UV_VERTICES[host.box3dFaceIndex!];
  if (!faceIndices || !uvIndices) return null;
  const projected = uvIndices.map((index) => {
    const physicalIndex = (faceIndices as readonly number[]).indexOf(index);
    return physicalIndex < 0
      ? null
      : projectBox3DPoint(physical[physicalIndex], scene.camera, perspective, focal);
  });
  const visual = host.vertices;
  if (
    visual.length !== 4 ||
    projected.some((point) => !point || ![point.x, point.y, point.p].every(Number.isFinite))
  )
    return null;

  const corners: MirrorFrameCorner[] = [];
  for (let index = 0; index < projected.length; index++) {
    const corner = projected[index]!;
    const authored = visual[index];
    // Near-plane-clamped Box3D faces need BSP fragment geometry, not the uncut face corners.
    if (
      Math.hypot(corner.x - authored.x, corner.y - authored.y, corner.p - (authored.p ?? 1)) > 1e-5
    )
      return null;
    const screen = {
      x: view.center.x + view.zoom * (corner!.x - view.camera.x),
      y: view.center.y + view.zoom * (corner!.y - view.camera.y),
    };
    const point = unprojectCanvasParallaxPoint(
      { ...screen, p: corner!.p },
      view.center,
      view.zoom,
      frameFocal
    );
    if (!point) return null;
    corners.push({ screen, point, p: corner!.p });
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
  reflectionAxis = plane.normal,
  invertDepthScaling = false
): readonly MirrorFrameCorner[] {
  const support =
    entity.spatial?.relation === 'on' && entity.spatial.parentNodeId
      ? scene.getObjectByName(entity.spatial.parentNodeId)
      : null;
  const surface =
    support instanceof QuadObject && !support.disabled
      ? captureMirrorFrameCorners(support, view)
      : null;

  const right = corners[2].screen;
  const left = corners[3].screen;
  const x = (right.x + left.x) / 2;
  const y = (right.y + left.y) / 2;
  let target = { x: 0, y: 0, z: 0 };
  let hasSurfaceTarget = false;
  const a = surface?.[0];
  for (const index of [1, 2]) {
    if (!surface || !a) break;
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
    const surfaceTarget = unprojectCanvasParallaxPoint(
      { x, y, p },
      view.center,
      view.zoom,
      view.focalLength
    );
    if (!surfaceTarget) break;
    target = surfaceTarget;
    hasSurfaceTarget = true;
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
    break;
  }
  const br = corners[2].point;
  const bl = corners[3].point;
  const anchor = { x: (br.x + bl.x) / 2, y: (br.y + bl.y) / 2, z: (br.z + bl.z) / 2 };
  if (!hasSurfaceTarget) target = anchor;
  if (!hasSurfaceTarget && !invertDepthScaling) return corners;
  const scaling = invertDepthScaling ? scene.getDepthScaleResolutionFor(entity) : null;
  let size = 1;
  let sizingCorrected = false;
  if (
    scaling &&
    Number.isFinite(scaling.scale) &&
    Number.isFinite(scaling.minimum) &&
    Number.isFinite(scaling.maximum) &&
    scaling.scale > 0 &&
    scaling.minimum >= 0 &&
    scaling.maximum > scaling.minimum &&
    entity.scale > 0
  ) {
    const baseScale = entity.modelScale * entity.subsceneItemScale;
    const inverseDepthScale = scaling.minimum + scaling.maximum - scaling.scale;
    if (Number.isFinite(baseScale) && baseScale > 0 && inverseDepthScale > 0) {
      let scale = baseScale * inverseDepthScale;
      if (scaling.source === 'quad') {
        // Keep the controller's optical-axis blend; scene-global scaling reverses directly.
        const length = Math.hypot(reflectionAxis.x, reflectionAxis.y, reflectionAxis.z);
        const depthWeight = length > 0 ? Math.abs(reflectionAxis.z) / length : 0;
        scale =
          baseScale * (inverseDepthScale + (scaling.minimum - inverseDepthScale) * depthWeight);
      }
      if (Number.isFinite(scale) && scale > 0) {
        size = scale / entity.scale;
        sizingCorrected = true;
      }
    }
  } else if (surface && support instanceof QuadObject) {
    const controller = support.components.find((c) => c.type === 'Depth scaling controller');
    if (controller && !entity.ignoreScaling && entity.scale > 0) {
      // The approach axis can run across the floor even when the carrier faces the camera.
      const baseScale = entity.modelScale * entity.subsceneItemScale;
      const minimum = Number.isFinite(controller.min) ? controller.min! : 0.5;
      const reference = minimum * baseScale;
      const length = Math.hypot(reflectionAxis.x, reflectionAxis.y, reflectionAxis.z);
      const depthWeight = length > 0 ? Math.abs(reflectionAxis.z) / length : 0;
      const scale = entity.scale + (reference - entity.scale) * depthWeight;
      if (Number.isFinite(scale) && scale > 0) {
        size = scale / entity.scale;
        sizingCorrected = true;
      }
    }
  }
  if (size === 1 && !hasSurfaceTarget) return corners;
  if (sizingCorrected) {
    const geometricScale = target.z / br.z;
    if (Number.isFinite(geometricScale) && geometricScale > 0) size *= geometricScale;
  }
  if (!Number.isFinite(size) || size <= 0) return corners;
  return corners.map((corner) => ({
    ...corner,
    point: {
      x: target.x + (corner.point.x - (br.x + bl.x) / 2) * size,
      y: target.y + (corner.point.y - (br.y + bl.y) / 2) * size,
      z: target.z,
    },
  }));
}
