import { Actor } from '../entities/Actor';
import { Entity, isStaticEntityType } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import type { Scene } from '../scene/Scene';
import type { MirrorComponent } from '../systems/ComponentSystem';
import { getSignedDistanceToPlane, type MirrorPlane, type Vector3 } from '../utils/MirrorMath';
import {
  alignMirrorFeet,
  captureMirrorFrameCorners,
  type MirrorFrameCorner,
  type MirrorFrameView,
} from './MirrorFrame';
import {
  getMirrorViewportEdgePadding,
  overlapsMirrorViewport,
  type MirrorViewportFrame,
} from './MirrorViewportGeometry';
import { clipMirrorQuad, isMirrorPolygonOnFrontSide } from './MirrorPlaneSide';

export interface MirrorCandidate {
  readonly source: Entity;
  readonly corners: readonly MirrorFrameCorner[];
  readonly clipped?: boolean;
}

/** Selects renderable sources in stable scene order without changing scene state. */
export function selectMirrorCandidates(
  scene: Scene,
  host: Entity,
  viewport: MirrorViewportFrame,
  plane: MirrorPlane,
  view: MirrorFrameView,
  approachAxis?: Vector3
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
      (isBox3DManaged(source) &&
        !(source instanceof QuadObject && source.box3dWorldVertices?.length === 4)) ||
      isSubsceneLayer(source) !== hostInSubscene
    )
      continue;
    const kind = sourceKind(source);
    if (!kind || source.components?.some((component) => component?.type === 'Mirror')) continue;
    if (kind === 'actor' && hostMirror.reflectActors === false) continue;
    if (kind === 'static' && hostMirror.reflectStatics === false) continue;
    if (kind === 'quad' && hostMirror.reflectQuads === false) continue;

    const frame = captureMirrorFrameCorners(source, view);
    if (!frame || frame.length < 3) continue;
    const corners =
      kind === 'quad'
        ? frame
        : alignMirrorFeet(
            scene,
            source,
            frame,
            view,
            plane,
            approachAxis,
            hostMirror.invertDepthScaling === true
          );
    const points = corners.map(({ point }) => point);
    const front = isMirrorPolygonOnFrontSide(points, plane);
    const distances =
      kind === 'quad' ? points.map((point) => getSignedDistanceToPlane(point, plane)) : [];
    const crossesPlane =
      distances.some((distance) => distance !== null && distance < 0) &&
      distances.some((distance) => distance !== null && distance > 0);
    if (kind === 'quad' && (!front || crossesPlane)) {
      const clip = clipMirrorQuad(points, plane);
      if (clip.length >= 3 && overlapsMirrorViewport(viewport, clip))
        candidates.push({ source, corners, clipped: true });
      continue;
    }
    if (!front) {
      if (kind !== 'actor' && source.spatial?.relation !== 'on') continue;
      const feet = {
        x: (points[2].x + points[3].x) / 2,
        y: (points[2].y + points[3].y) / 2,
        z: (points[2].z + points[3].z) / 2,
      };
      const feetDistance = getSignedDistanceToPlane(feet, plane);
      if (feetDistance === null || feetDistance < -1e-6) continue;
    }
    const support =
      kind === 'actor' && source.spatial?.relation === 'on' && source.spatial.parentNodeId
        ? scene.getObjectByName(source.spatial.parentNodeId)
        : null;
    const supportFrame =
      support instanceof QuadObject && !support.disabled
        ? captureMirrorFrameCorners(support, view)
        : null;
    const edgePadding =
      supportFrame &&
      overlapsMirrorViewport(
        viewport,
        supportFrame.map(({ point }) => point)
      )
        ? getMirrorViewportEdgePadding(viewport, 0.05)
        : 0;
    if (!overlapsMirrorViewport(viewport, points, edgePadding)) continue;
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
