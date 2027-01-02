import { Actor } from '../entities/Actor';
import { Entity, isStaticEntityType } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import type { Scene } from '../scene/Scene';
import type { MirrorComponent } from '../systems/ComponentSystem';
import {
  doPolygonsIntersect2D,
  getEdgeConvergenceAxis,
  getWallConvergenceAxis,
  type MirrorPlane,
} from '../utils/MirrorMath';
import { getParallaxFocalLength, projectCanvasParallaxPoint } from '../utils/Parallax';
import { selectMirrorCandidates } from './MirrorCandidates';
import { clipMirrorQuad } from './MirrorPlaneSide';
import {
  getMirrorFrameFocalLength,
  captureMirrorFrameCorners,
  type MirrorFrameCorner,
  type MirrorFrameView,
} from './MirrorFrame';
import {
  createMirrorBillboard,
  getEdgeDepthFactor,
  alignMirrorBillboardToAnchorDepth,
  reflectAndProjectPolygon,
  reflectMirrorPoint,
  projectMirrorSprite,
} from './MirrorProjection';
import { resolveMirrorOpticalPlane, resolveMirrorViewport } from './MirrorViewport';
import { createMirrorViewportFrame } from './MirrorViewportGeometry';
import { getMirrorActorDirection } from './MirrorActorDirection';
import type { MirrorActorVisual } from './MirrorActorVisuals';

export interface MirrorDrawCommand {
  source: Entity;
  /** Per-source distance fade applied once when the source image is composited. */
  distanceOpacity?: number;
  corners: MirrorFrameCorner[];
  clippedMesh?: Array<{ screen: { x: number; y: number }; u: number; v: number; depth: number }>;
  clip?: { x: number; y: number }[];
  depth: number;
  layer: number;
  actorVisual?: MirrorActorVisual;
}

/** Returns the per-source alpha for an optional authored-coordinate Mirror distance fade. */
export function getMirrorDistanceOpacity(
  source: Entity,
  host: Entity,
  component: MirrorComponent
): number {
  const maximum = component.maxDistancePx;
  if (
    component.distanceFadeEnabled !== true ||
    !Number.isFinite(maximum) ||
    maximum! <= 0 ||
    !Number.isFinite(source.x) ||
    !Number.isFinite(source.y)
  )
    return 1;

  const center = getMirrorAuthoredCenter(host);
  if (!center) return 1;
  const distance = Math.max(Math.abs(source.x - center.x), Math.abs(source.y - center.y));
  if (!Number.isFinite(distance) || distance <= maximum! * 0.8) return 1;
  if (distance >= maximum!) return 0;
  return Math.max(0, Math.min(1, (maximum! - distance) / (maximum! * 0.2)));
}

function getMirrorAuthoredCenter(host: Entity): { x: number; y: number } | null {
  const quad = host instanceof QuadObject ? host : null;
  const vertices = quad?.box3dWorldVertices?.length
    ? quad.box3dWorldVertices
    : quad?.getEffectiveVertices();
  if (vertices && vertices.length >= 3) {
    let x = 0;
    let y = 0;
    for (const point of vertices) {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
      x += point.x / vertices.length;
      y += point.y / vertices.length;
    }
    return { x, y };
  }
  if (!Number.isFinite(host.x) || !Number.isFinite(host.y)) return null;
  // Entity anchors sit at the center of the bottom edge; Mirror center is halfway up.
  const { height } = host.getRenderedSize();
  if (!Number.isFinite(height)) return null;
  return { x: host.x, y: host.y - height / 2 };
}

/** Resolves one frame of reflection geometry without updating the scene or its sources. */
export function buildMirrorCommands(
  scene: Scene,
  host: Entity,
  component: MirrorComponent,
  view: MirrorFrameView,
  resolveActorVisual?: (actor: Actor, direction: Actor['direction']) => MirrorActorVisual | null
): { aperture: MirrorFrameCorner[]; commands: MirrorDrawCommand[] } | null {
  if (
    !scene ||
    !host ||
    !component ||
    component.enabled === false ||
    host.disabled ||
    host.visible === false ||
    host instanceof Actor ||
    !(host instanceof Entity) ||
    (!(host instanceof QuadObject) && !isStaticEntityType(host.type))
  )
    return null;
  const focalLength = getMirrorFrameFocalLength(host, scene);
  if (focalLength === null) return null;
  view = { ...view, focalLength };
  const aperture = captureMirrorFrameCorners(host, view);
  const viewportCorners = resolveMirrorViewport(component, scene, view);
  if (!aperture || !viewportCorners) return null;
  // TL→TR→BR→BL is the authored front winding in logical canvas coordinates.
  const origin = aperture[0].screen;
  const winding = aperture.reduce((sum, corner, index) => {
    const next = aperture[(index + 1) % aperture.length].screen;
    return (
      sum +
      (corner.screen.x - origin.x) * (next.y - origin.y) -
      (corner.screen.y - origin.y) * (next.x - origin.x)
    );
  }, 0);
  if (!Number.isFinite(winding) || winding <= 1e-6) return null;
  const optical = resolveMirrorOpticalPlane(component, host, aperture, scene, view);
  const viewport = createMirrorViewportFrame(viewportCorners, component.vertexMap);
  const plane = optical?.plane;
  if (!plane || !viewport) return null;
  const box3DHost =
    host instanceof QuadObject &&
    !!(host.box3dCameraProjected || host.box3dWorldVertices || host.box3dFaceIndex !== undefined);
  let approachAxis = getMirrorApproachAxis(component, viewportCorners, plane, box3DHost);
  // Keep the Actor artwork's view independent of pseudo-perspective positional calibration.
  const observer = reflectMirrorPoint({ x: 0, y: 0, z: 0 }, plane);
  if (!observer) return null;
  const actorObserver =
    component.actorView === 'apertureObserver'
      ? (projectApertureMidpoint(aperture, plane) ?? observer)
      : observer;
  const apertureScreen = aperture.map(({ screen }) => screen);
  const scale =
    typeof component.reflectionScale === 'number' && Number.isFinite(component.reflectionScale)
      ? Math.max(0.01, Math.min(2, component.reflectionScale))
      : 1;
  const { x: offsetX = 0, y: offsetY = 0 } = component.registrationOffset ?? {};
  const commands: MirrorDrawCommand[] = [];
  if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) return { aperture, commands };
  const hasRegistrationOffset = offsetX !== 0 || offsetY !== 0;
  let candidates = selectMirrorCandidates(scene, host, viewport, plane, view, approachAxis);
  if (
    component.approachAxis === 'edgeConvergence' &&
    !approachAxis &&
    Math.abs(plane.normal.y) > 0.85
  ) {
    approachAxis = getWallConvergenceAxis(
      candidates
        .filter(({ source }) => source instanceof QuadObject)
        .map(({ corners }) => corners.map(({ point }) => point)),
      plane
    );
    if (approachAxis)
      candidates = selectMirrorCandidates(scene, host, viewport, plane, view, approachAxis);
  }
  let depthFactor = 1;
  if (component.approachAxis === 'edgeConvergence' && approachAxis) {
    for (const { source, corners } of candidates) {
      if (source instanceof QuadObject) {
        depthFactor = Math.min(
          depthFactor,
          getEdgeDepthFactor(corners, viewportCorners, plane, approachAxis)
        );
      }
    }
  }
  for (const candidate of candidates) {
    const distanceOpacity = getMirrorDistanceOpacity(candidate.source, host, component);
    if (distanceOpacity <= 0) continue;
    const sourceFrame = candidate.corners;
    let actorVisual: MirrorActorVisual | undefined;
    if (candidate.source instanceof Actor && resolveActorVisual) {
      const [, , br, bl] = sourceFrame;
      const anchor = {
        x: (bl.point.x + br.point.x) / 2,
        y: (bl.point.y + br.point.y) / 2,
        z: (bl.point.z + br.point.z) / 2,
      };
      const heading = {
        up: { x: 0, y: 0, z: 1 },
        down: { x: 0, y: 0, z: -1 },
        left: { x: -1, y: 0, z: 0 },
        right: { x: 1, y: 0, z: 0 },
      }[candidate.source.direction];
      const direction = getMirrorActorDirection(
        heading,
        anchor,
        actorObserver,
        component.actorSideMode ?? 'observer',
        component.actorView,
        component.actorProfileAngle ?? 45
      );
      actorVisual = resolveActorVisual(candidate.source, direction) ?? undefined;
    }
    const billboard =
      candidate.source instanceof QuadObject
        ? null
        : createMirrorBillboard(
            sourceFrame,
            observer,
            actorVisual?.widthScale,
            actorVisual?.heightScale
          );
    if (!(candidate.source instanceof QuadObject) && !billboard) continue;
    const actorBillboard = billboard
      ? alignMirrorBillboardToAnchorDepth(
          billboard,
          {
            x: (sourceFrame[2].point.x + sourceFrame[3].point.x) / 2,
            y: (sourceFrame[2].point.y + sourceFrame[3].point.y) / 2,
            z: (sourceFrame[2].point.z + sourceFrame[3].point.z) / 2,
          },
          plane,
          depthFactor
        )
      : billboard;
    if (!(candidate.source instanceof QuadObject) && !actorBillboard) continue;
    const sourceCorners = billboard
      ? sourceFrame.map((corner, index) => ({ ...corner, point: actorBillboard![index] }))
      : sourceFrame;
    let billboardAnchor;
    if (billboard) {
      const [, , br, bl] = sourceCorners;
      const sourceAnchor = {
        x: (bl.point.x + br.point.x) / 2,
        y: (bl.point.y + br.point.y) / 2,
        z: (bl.point.z + br.point.z) / 2,
      };
      const projectedAnchor = reflectMirrorPoint(sourceAnchor, plane, approachAxis, depthFactor);
      if (projectedAnchor) billboardAnchor = { source: sourceAnchor, target: projectedAnchor };
    }
    const reflected = reflectAndProjectPolygon(
      sourceCorners,
      plane,
      view,
      billboardAnchor ? undefined : approachAxis,
      billboardAnchor,
      component.approachAxis === 'edgeConvergence' && approachAxis && !billboard
        ? viewportCorners
        : undefined,
      depthFactor,
      candidate.clipped
    );
    if (!reflected) continue;
    const aspectPoints =
      component.preserveSpriteAspect === true && billboardAnchor && billboard
        ? (projectMirrorSprite(
            billboardAnchor.target,
            billboard,
            view,
            reflected.points[2].x < reflected.points[3].x,
            reflected.points[0].y + reflected.points[1].y >
              reflected.points[2].y + reflected.points[3].y
          ) ?? reflected.points)
        : reflected.points;
    const billboardScale = billboardAnchor ? scale : 1;
    const feetAnchor = billboardAnchor
      ? {
          x: (aspectPoints[2].x + aspectPoints[3].x) / 2,
          y: (aspectPoints[2].y + aspectPoints[3].y) / 2,
        }
      : null;
    const projectedPoints =
      billboardScale !== 1 || hasRegistrationOffset
        ? aspectPoints.map(({ x, y }) => ({
            x: (feetAnchor ? feetAnchor.x + (x - feetAnchor.x) * billboardScale : x) + offsetX,
            y: (feetAnchor ? feetAnchor.y + (y - feetAnchor.y) * billboardScale : y) + offsetY,
          }))
        : aspectPoints;
    const clipped =
      candidate.clipped && !reflected.clippedVertices
        ? clipMirrorQuad(
            sourceCorners.map(({ point }) => point),
            plane,
            reflected.points3D
          )
        : undefined;
    const clip = reflected.clippedVertices
      ? reflected.clippedVertices.map(({ screen }) => ({
          x: screen.x + offsetX,
          y: screen.y + offsetY,
        }))
      : clipped?.map((point) => {
          const screen = projectCanvasParallaxPoint(
            point,
            view.center,
            view.zoom,
            view.focalLength
          );
          return screen && { x: screen.x + offsetX, y: screen.y + offsetY };
        });
    if (clip?.some((point) => !point)) continue;
    const visible = clip?.filter((point) => point !== null);
    if (!doPolygonsIntersect2D(apertureScreen, visible ?? projectedPoints)) continue;
    const corners = projectedPoints.map((screen, index) => ({
      screen,
      point: reflected.points3D[index],
      p: (view.focalLength ?? getParallaxFocalLength()) / reflected.points3D[index].z,
    }));
    const depth =
      reflected.points3D.reduce((sum, point) => sum + point.z, 0) / reflected.points3D.length;
    commands.push({
      source: candidate.source,
      distanceOpacity,
      corners,
      clippedMesh: reflected.clippedVertices?.map(({ screen, point3D, u, v }) => ({
        screen: hasRegistrationOffset ? { x: screen.x + offsetX, y: screen.y + offsetY } : screen,
        u,
        v,
        depth: point3D.z,
      })),
      clip: visible,
      depth,
      layer: candidate.source.layer ?? 0,
      actorVisual,
    });
  }
  commands.sort((a, b) => a.layer - b.layer || b.depth - a.depth);
  return { aperture, commands };
}

export function projectApertureMidpoint(
  aperture: readonly MirrorFrameCorner[],
  plane: { point: { x: number; y: number; z: number }; normal: { x: number; y: number; z: number } }
) {
  const midpoint = aperture.reduce(
    (sum, { point }) => ({
      x: sum.x + point.x / aperture.length,
      y: sum.y + point.y / aperture.length,
      z: sum.z + point.z / aperture.length,
    }),
    { x: 0, y: 0, z: 0 }
  );
  const normalLength = Math.hypot(plane.normal.x, plane.normal.y, plane.normal.z);
  if (!Number.isFinite(normalLength) || normalLength <= 1e-8) return null;
  const nx = plane.normal.x / normalLength,
    ny = plane.normal.y / normalLength,
    nz = plane.normal.z / normalLength;
  const distance =
    (midpoint.x - plane.point.x) * nx +
    (midpoint.y - plane.point.y) * ny +
    (midpoint.z - plane.point.z) * nz;
  return {
    x: midpoint.x - distance * nx,
    y: midpoint.y - distance * ny,
    z: midpoint.z - distance * nz,
  };
}

export function getMirrorApproachAxis(
  component: MirrorComponent,
  viewportCorners: readonly MirrorFrameCorner[],
  plane: MirrorPlane,
  includeVertical = false
) {
  if (component.approachAxis === 'edgeConvergence') {
    return getEdgeConvergenceAxis(
      viewportCorners.map(({ point }) => point),
      plane
    );
  }
  const [v0, v1, , v3] = viewportCorners.map(({ point }) => point);
  const approachEnd =
    component.approachAxis === 'viewportU'
      ? v1
      : component.approachAxis === 'viewportV'
        ? v3
        : undefined;
  return (
    approachEnd && {
      x: approachEnd.x - v0.x,
      y: includeVertical ? approachEnd.y - v0.y : 0,
      z: approachEnd.z - v0.z,
    }
  );
}
