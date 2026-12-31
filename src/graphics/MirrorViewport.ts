import { Actor } from '../entities/Actor';
import { Entity } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import type { Scene } from '../scene/Scene';
import type { MirrorComponent, MirrorViewportVertex } from '../systems/ComponentSystem';
import {
  getParallaxFocalLength,
  projectCanvasParallaxPoint,
  unprojectCanvasParallaxPoint,
} from '../utils/Parallax';
import { createMirrorPlane, getSignedDistanceToPlane, type MirrorPlane } from '../utils/MirrorMath';
import {
  captureMirrorFrameCorners,
  type MirrorFrameCorner,
  type MirrorFrameView,
} from './MirrorFrame';

export function getMirrorViewportReferenceWarning(
  component: MirrorComponent,
  scene: Scene
): string | null {
  const viewport = component?.viewport;
  if (!viewport || typeof viewport !== 'object') return null;
  const bindings =
    viewport.kind === 'linked'
      ? [{ name: viewport.targetName, type: undefined }]
      : viewport.kind === 'manual' && Array.isArray(viewport.vertices)
        ? viewport.vertices.flatMap((vertex) =>
            vertex?.binding ? [{ name: vertex.binding.targetName, type: vertex.binding.type }] : []
          )
        : [];
  for (const { name, type } of bindings) {
    const target = findViewportTarget(scene, name);
    if (!target) return 'Mirror viewport target was not found.';
    if (target instanceof Actor) return 'Mirror viewport target is invalid.';
    if (type === 'grid' && !(target instanceof QuadObject))
      return 'Mirror viewport target is invalid.';
    if (target instanceof QuadObject) {
      const issue = getQuadBindingIssue(target, scene);
      if (issue === 'cycle') return 'Mirror viewport contains a cyclic Quad binding.';
      if (issue === 'missing') return 'Mirror viewport target was not found.';
      if (issue) return 'Mirror viewport contains an invalid Quad binding.';
    }
  }
  return null;
}

/** Resolves the authored selection region without modifying linked scene objects. */
export function resolveMirrorViewport(
  component: MirrorComponent,
  scene: Scene,
  view: MirrorFrameView
): MirrorFrameCorner[] | null {
  if (!component || typeof component !== 'object') return null;
  const viewport = component.viewport;
  if (!viewport || typeof viewport !== 'object') return null;
  if (viewport.kind === 'linked') {
    const target = findViewportTarget(scene, viewport.targetName);
    if (!target || target instanceof Actor || !hasValidQuadBindings(target, scene)) return null;
    return captureMirrorFrameCorners(target, view);
  }
  if (
    viewport.kind !== 'manual' ||
    !Array.isArray(viewport.vertices) ||
    viewport.vertices.length !== 4
  )
    return null;
  const corners = viewport.vertices.map((vertex) =>
    resolveVertex(vertex, component.heightOffset ?? 0, scene, view)
  );
  return corners.every((corner): corner is MirrorFrameCorner => corner !== null) ? corners : null;
}

/** Resolves the reflection plane independently from the visible host aperture. */
export function resolveMirrorOpticalPlane(
  component: MirrorComponent,
  host: Entity,
  aperture: readonly MirrorFrameCorner[],
  scene: Scene,
  view: MirrorFrameView
): { plane: MirrorPlane } | null {
  const viewport = resolveMirrorViewport(component, scene, view);
  if (!viewport) return null;
  const viewer = viewport.reduce(
    (center, corner) => ({
      x: center.x + corner.point.x / viewport.length,
      y: center.y + corner.point.y / viewport.length,
      z: center.z + corner.point.z / viewport.length,
    }),
    { x: 0, y: 0, z: 0 }
  );
  const createOpticalPlane = (corners: readonly { x: number; y: number; z: number }[]) => {
    const plane = createMirrorPlane(corners, viewer);
    if (!plane) return null;
    let scale = 0;
    for (let i = 0; i < corners.length; i++) {
      for (let j = i + 1; j < corners.length; j++) {
        const a = corners[i];
        const b = corners[j];
        scale = Math.max(scale, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
      }
    }
    const viewerDistance = getSignedDistanceToPlane(viewer, plane);
    // A linked viewport can place its centroid in the optical plane. In that
    // grazing case, preserve createMirrorPlane's authored winding/origin side.
    return viewerDistance !== null && Math.abs(viewerDistance) <= scale * 1e-8
      ? createMirrorPlane(corners)
      : plane;
  };
  const optical = component.opticalPlane;
  if (!optical) {
    const plane = createOpticalPlane(aperture.map(({ point }) => point));
    return plane ? { plane } : null;
  }
  if (optical.kind === 'linkedQuad') {
    if (typeof optical.targetName !== 'string' || !optical.targetName.trim()) return null;
    const target = findViewportTarget(scene, optical.targetName);
    if (!(target instanceof QuadObject) || target === host || !hasValidQuadBindings(target, scene))
      return null;
    const corners = captureMirrorFrameCorners(target, view);
    const plane = corners && createOpticalPlane(corners.map(({ point }) => point));
    return plane ? { plane } : null;
  }
  if (optical.kind !== 'viewportEdge' || ![0, 1, 2, 3].includes(optical.edge)) return null;
  const a = viewport[optical.edge]?.point;
  const b = viewport[(optical.edge + 1) % 4]?.point;
  if (!a || !b) return null;
  const edge = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  let rise = { x: 0, y: 1, z: 0 };
  if (Math.hypot(edge.x, edge.z) <= Math.hypot(edge.x, edge.y, edge.z) * 1e-6)
    rise = { x: 1, y: 0, z: 0 };
  const plane = createOpticalPlane([
    a,
    b,
    { x: b.x + rise.x, y: b.y + rise.y, z: b.z + rise.z },
    { x: a.x + rise.x, y: a.y + rise.y, z: a.z + rise.z },
  ]);
  return plane ? { plane } : null;
}

function resolveVertex(
  vertex: MirrorViewportVertex,
  heightOffset: number,
  scene: Scene,
  view: MirrorFrameView
): MirrorFrameCorner | null {
  if (!vertex || typeof vertex !== 'object') return null;
  const binding = vertex.binding;
  if (!binding) {
    const screen = {
      x: view.center.x + view.zoom * (vertex.x - view.camera.x * vertex.p),
      y: view.center.y + view.zoom * (vertex.y - view.camera.y * vertex.p),
    };
    const point = unprojectCanvasParallaxPoint(
      { ...screen, p: vertex.p },
      view.center,
      view.zoom,
      view.focalLength
    );
    return point ? { screen, p: vertex.p, point } : null;
  }
  const target = findViewportTarget(scene, binding.targetName);
  if (
    !target ||
    target instanceof Actor ||
    !Number.isFinite(heightOffset) ||
    !hasValidQuadBindings(target, scene)
  )
    return null;
  let base: MirrorFrameCorner | null = null;
  if (binding.type === 'vertex') {
    const index = binding.index;
    if (!Number.isInteger(index) || index! < 0 || index! > 3) return null;
    base = captureMirrorFrameCorners(target, view)?.[index!] ?? null;
  } else if (binding.type === 'grid' && target instanceof QuadObject) {
    const u = binding.gridU;
    const v = binding.gridV;
    if (
      u === undefined ||
      v === undefined ||
      !Number.isFinite(u) ||
      !Number.isFinite(v) ||
      u < 0 ||
      u > 1 ||
      v < 0 ||
      v > 1 ||
      !captureMirrorFrameCorners(target, view)
    )
      return null;
    const inner = target.getGridPointAt(u, v, true);
    const p = target.getParallaxAtGrid(u, v);
    const screen = {
      x: view.center.x + view.zoom * (inner.x - view.camera.x * target.parallax),
      y: view.center.y + view.zoom * (inner.y - view.camera.y * target.parallax),
    };
    const point = unprojectCanvasParallaxPoint(
      { ...screen, p },
      view.center,
      view.zoom,
      view.focalLength
    );
    if (point) base = { screen, p, point };
  }
  if (!base) return null;
  const offset = vertex.offset;
  const point = {
    x: base.point.x + (offset?.x ?? 0),
    y: base.point.y + heightOffset + (offset?.y ?? 0),
    z: base.point.z + (offset?.z ?? 0),
  };
  const screen = projectCanvasParallaxPoint(point, view.center, view.zoom, view.focalLength);
  const p = (view.focalLength ?? getParallaxFocalLength()) / point.z;
  return screen && Number.isFinite(p) && p > 0 ? { point, screen, p } : null;
}

function findViewportTarget(scene: Scene, name: string): Entity | undefined {
  if (typeof name !== 'string' || !name.trim()) return undefined;
  return scene.findEntity(name, true);
}

/** A linked Quad may contain vertex constraints; reject dangling or cyclic chains. */
function getQuadBindingIssue(
  target: QuadObject,
  scene: Scene
): 'cycle' | 'missing' | 'invalid' | null {
  const states = new Map<QuadObject, number[]>();
  const pending: Array<{ quad: QuadObject; index: number; exit: boolean }> = [0, 1, 2, 3].map(
    (index) => ({ quad: target, index, exit: false })
  );
  while (pending.length) {
    const { quad, index, exit } = pending.pop()!;
    let state = states.get(quad);
    if (!state) states.set(quad, (state = [0, 0, 0, 0]));
    if (exit) {
      state[index] = 2;
      continue;
    }
    if (state[index] === 1) return 'cycle';
    if (state[index] === 2) continue;
    const vertex = quad.vertices[index];
    if (!vertex) return 'invalid';
    state[index] = 1;
    pending.push({ quad, index, exit: true });
    const binding = vertex.binding;
    if (!binding) continue;
    const linked = findViewportTarget(scene, binding.targetName);
    if (!linked) return 'missing';
    if (!(linked instanceof QuadObject)) return 'invalid';
    if (binding.type === 'vertex') {
      const linkedIndex = binding.index ?? 0;
      if (!Number.isInteger(linkedIndex) || linkedIndex < 0 || linkedIndex > 3) return 'invalid';
      pending.push({ quad: linked, index: linkedIndex, exit: false });
    } else if (binding.type === 'grid') {
      for (let linkedIndex = 0; linkedIndex < 4; linkedIndex++)
        pending.push({ quad: linked, index: linkedIndex, exit: false });
    } else return 'invalid';
  }
  return null;
}

function hasValidQuadBindings(target: Entity, scene: Scene): boolean {
  return !(target instanceof QuadObject) || getQuadBindingIssue(target, scene) === null;
}
