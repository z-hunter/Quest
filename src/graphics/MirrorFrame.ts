import { Entity } from '../entities/Entity';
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
