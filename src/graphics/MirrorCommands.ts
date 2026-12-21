import { Actor } from '../entities/Actor';
import { Entity, isStaticEntityType } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import type { Scene } from '../scene/Scene';
import type { MirrorComponent } from '../systems/ComponentSystem';
import { doPolygonsIntersect2D } from '../utils/MirrorMath';
import { getParallaxFocalLength } from '../utils/Parallax';
import { selectMirrorCandidates } from './MirrorCandidates';
import {
  captureMirrorFrameCorners,
  type MirrorFrameCorner,
  type MirrorFrameView,
} from './MirrorFrame';
import {
  createMirrorBillboard,
  alignMirrorBillboardToAnchorDepth,
  reflectAndProjectPolygon,
  reflectMirrorPoint,
  preserveProjectedBillboardAspect,
} from './MirrorProjection';
import { resolveMirrorOpticalPlane, resolveMirrorViewport } from './MirrorViewport';
import { createMirrorViewportFrame } from './MirrorViewportGeometry';
import { getMirrorActorDirection } from './MirrorActorDirection';
import type { MirrorActorVisual } from './MirrorActorVisuals';

export interface MirrorDrawCommand {
  source: Entity;
  corners: MirrorFrameCorner[];
  depth: number;
  layer: number;
  actorVisual?: MirrorActorVisual;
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
  const [v0, v1, , v3] = viewportCorners.map(({ point }) => point);
  const approachEnd =
    component.approachAxis === 'viewportU'
      ? v1
      : component.approachAxis === 'viewportV'
        ? v3
        : undefined;
  const approachAxis = approachEnd && {
    x: approachEnd.x - v0.x,
    y: 0,
    z: approachEnd.z - v0.z,
  };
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
      ? Math.max(0.5, Math.min(2, component.reflectionScale))
      : 1;
  const { x: offsetX = 0, y: offsetY = 0 } = component.registrationOffset ?? {};
  const commands: MirrorDrawCommand[] = [];
  if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) return { aperture, commands };
  const transform = scale !== 1 || offsetX !== 0 || offsetY !== 0;
  const scaleOrigin =
    scale !== 1
      ? apertureScreen.reduce(
          (sum, point) => ({
            x: sum.x + point.x / apertureScreen.length,
            y: sum.y + point.y / apertureScreen.length,
          }),
          { x: 0, y: 0 }
        )
      : { x: 0, y: 0 };
  const shiftX = offsetX + scaleOrigin.x * (1 - scale);
  const shiftY = offsetY + scaleOrigin.y * (1 - scale);
  for (const candidate of selectMirrorCandidates(scene, host, viewport, plane, view)) {
    let actorVisual: MirrorActorVisual | undefined;
    if (candidate.source instanceof Actor && resolveActorVisual) {
      const [, , br, bl] = candidate.corners;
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
            candidate.corners,
            observer,
            actorVisual?.widthScale,
            actorVisual?.heightScale
          );
    if (!(candidate.source instanceof QuadObject) && !billboard) continue;
    const actorBillboard =
      billboard && candidate.source instanceof Actor
        ? alignMirrorBillboardToAnchorDepth(
            billboard,
            {
              x: (candidate.corners[2].point.x + candidate.corners[3].point.x) / 2,
              y: (candidate.corners[2].point.y + candidate.corners[3].point.y) / 2,
              z: (candidate.corners[2].point.z + candidate.corners[3].point.z) / 2,
            },
            plane
          )
        : billboard;
    if (!(candidate.source instanceof QuadObject) && !actorBillboard) continue;
    const sourceCorners = billboard
      ? candidate.corners.map((corner, index) => ({ ...corner, point: actorBillboard![index] }))
      : candidate.corners;
    let billboardAnchor;
    if (billboard && approachAxis) {
      const [, , br, bl] = sourceCorners;
      const sourceAnchor = {
        x: (bl.point.x + br.point.x) / 2,
        y: (bl.point.y + br.point.y) / 2,
        z: (bl.point.z + br.point.z) / 2,
      };
      const projectedAnchor = reflectMirrorPoint(sourceAnchor, plane, approachAxis);
      if (projectedAnchor) billboardAnchor = { source: sourceAnchor, target: projectedAnchor };
    }
    const reflected = reflectAndProjectPolygon(
      sourceCorners,
      plane,
      view,
      billboardAnchor ? undefined : approachAxis,
      billboardAnchor
    );
    if (!reflected) continue;
    const aspectPoints =
      component.preserveSpriteAspect === true &&
      (candidate.source instanceof Actor || isStaticEntityType(candidate.source.type))
        ? (preserveProjectedBillboardAspect(
            reflected.points,
            sourceCorners.map(({ point }) => point)
          ) ?? reflected.points)
        : reflected.points;
    const projectedPoints = transform
      ? aspectPoints.map(({ x, y }) => ({ x: x * scale + shiftX, y: y * scale + shiftY }))
      : aspectPoints;
    if (!doPolygonsIntersect2D(apertureScreen, projectedPoints)) continue;
    const corners = projectedPoints.map((screen, index) => ({
      screen,
      point: reflected.points3D[index],
      p: getParallaxFocalLength() / reflected.points3D[index].z,
    }));
    const depth =
      reflected.points3D.reduce((sum, point) => sum + point.z, 0) / reflected.points3D.length;
    commands.push({
      source: candidate.source,
      corners,
      depth,
      layer: candidate.source.layer ?? 0,
      actorVisual,
    });
  }
  commands.sort((a, b) => a.layer - b.layer || b.depth - a.depth);
  return { aperture, commands };
}

function projectApertureMidpoint(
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
