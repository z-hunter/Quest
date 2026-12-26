import { Actor } from '../entities/Actor';
import { Entity, isStaticEntityType } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import type { Scene } from '../scene/Scene';
import type { MirrorComponent } from '../systems/ComponentSystem';
import { getSignedDistanceToPlane, type MirrorPlane } from '../utils/MirrorMath';
import {
  captureMirrorFrameCorners,
  type MirrorFrameCorner,
  type MirrorFrameView,
} from './MirrorFrame';
import { overlapsMirrorViewport, type MirrorViewportFrame } from './MirrorViewportGeometry';
import { getMirrorPolygonTolerance, isMirrorPolygonOnFrontSide } from './MirrorPlaneSide';

export interface MirrorCandidate {
  readonly source: Entity;
  readonly corners: readonly MirrorFrameCorner[];
}

/** Selects renderable sources in stable scene order without changing scene state. */
export function selectMirrorCandidates(
  scene: Scene,
  host: Entity,
  viewport: MirrorViewportFrame,
  plane: MirrorPlane,
  view: MirrorFrameView
): MirrorCandidate[] {
  if (!scene || !host || !viewport || !plane || !view) return [];
  const hostMirror = host.components?.find((component) => component?.type === 'Mirror') as
    | MirrorComponent
    | undefined;
  if (!hostMirror || hostMirror.enabled === false) return [];

  const candidates: MirrorCandidate[] = [];
  const activeSubscene = scene.activeSubscene?.trim();
  const isSubsceneLayer = (entity: Entity) =>
    !!activeSubscene &&
    (entity.groupID?.trim() === activeSubscene || scene.subsceneEntities.has(entity));
  const hostInSubscene = isSubsceneLayer(host);
  for (const source of scene.entities ?? []) {
    if (
      source === host ||
      source.disabled ||
      source.visible === false ||
      (source as Entity & { box3dHidden?: boolean }).box3dHidden ||
      isBox3DManaged(source) ||
      isSubsceneLayer(source) !== hostInSubscene
    )
      continue;
    const kind = sourceKind(source);
    if (!kind || source.components?.some((component) => component?.type === 'Mirror')) continue;
    if (kind === 'actor' && hostMirror.reflectActors === false) continue;
    if (kind === 'static' && hostMirror.reflectStatics === false) continue;
    if (kind === 'quad' && hostMirror.reflectQuads === false) continue;

    const corners = captureMirrorFrameCorners(source, view);
    if (!corners || corners.length < 3) continue;
    const points = corners.map(({ point }) => point);
    if (!isMirrorPolygonOnFrontSide(points, plane)) {
      if (kind !== 'actor') continue;
      const distances = points.map((point) => getSignedDistanceToPlane(point, plane));
      const tolerance = getMirrorPolygonTolerance(points);
      const feet = {
        x: (points[2].x + points[3].x) / 2,
        y: (points[2].y + points[3].y) / 2,
        z: (points[2].z + points[3].z) / 2,
      };
      const feetDistance = getSignedDistanceToPlane(feet, plane);
      if (
        !distances.some((distance) => distance !== null && distance > tolerance) ||
        !distances.some((distance) => distance !== null && distance < -tolerance) ||
        feetDistance === null ||
        feetDistance <= tolerance
      )
        continue;
    }
    if (!overlapsMirrorViewport(viewport, points)) continue;
    candidates.push({ source, corners });
  }
  return candidates;
}

function sourceKind(source: Entity): 'actor' | 'static' | 'quad' | null {
  if (source instanceof Actor) return 'actor';
  if (source instanceof QuadObject) return 'quad';
  if (source instanceof Entity && isStaticEntityType(source.type)) return 'static';
  return null;
}

function isBox3DManaged(source: Entity): boolean {
  const value = source as Entity & {
    __box3dSurfaceAnchor?: unknown;
    box3dFaceIndex?: unknown;
    box3dWorldVertices?: unknown;
    box3dCameraProjected?: unknown;
  };
  return (
    value.__box3dSurfaceAnchor !== undefined ||
    value.box3dFaceIndex !== undefined ||
    value.box3dWorldVertices !== undefined ||
    value.box3dCameraProjected === true
  );
}
