import type { Vector3 } from '../utils/MirrorMath';

export type MirrorActorDirectionName = 'up' | 'down' | 'left' | 'right';
export type MirrorActorSideMode = 'observer' | 'mirroredScreen';
export type MirrorActorView = 'reflectedObserver' | 'cameraObserver' | 'apertureObserver';

/** Chooses the source Actor sprite direction seen by a mirror's virtual observer. */
export function getMirrorActorDirection(
  heading: Vector3,
  anchor: Vector3,
  virtualObserver: Vector3,
  sideMode: MirrorActorSideMode = 'observer',
  actorView: MirrorActorView = 'reflectedObserver',
  profileAngle = 45
): MirrorActorDirectionName {
  if (actorView === 'cameraObserver') return headingToDirection(heading);
  const values = [
    heading?.x,
    heading?.y,
    heading?.z,
    anchor?.x,
    anchor?.y,
    anchor?.z,
    virtualObserver?.x,
    virtualObserver?.y,
    virtualObserver?.z,
  ];
  if (!values.every(Number.isFinite)) return 'down';

  const dx = virtualObserver.x - anchor.x;
  const dz = virtualObserver.z - anchor.z;
  const length = Math.hypot(dx, dz);
  if (length <= 1e-6) return 'down';
  const vx = dx / length;
  const vz = dz / length;
  // R = cross((0,-1,0), V), matching the mirror billboard's horizontal axis.
  const front = heading.x * vx + heading.z * vz;
  const side = heading.x * -vz + heading.z * vx;
  const angle =
    Number.isFinite(profileAngle) && profileAngle > 0 && profileAngle < 90 ? profileAngle : 45;
  if (Math.abs(front) >= Math.abs(side) * Math.tan((angle * Math.PI) / 180)) {
    return front >= 0 ? 'down' : 'up';
  }
  const direction = side >= 0 ? 'right' : 'left';
  return sideMode === 'mirroredScreen' ? (direction === 'right' ? 'left' : 'right') : direction;
}

function headingToDirection(heading: Vector3): MirrorActorDirectionName {
  if (!heading || ![heading.x, heading.y, heading.z].every(Number.isFinite)) return 'down';
  if (Math.abs(heading.z) >= Math.abs(heading.x)) return heading.z <= 0 ? 'down' : 'up';
  return heading.x < 0 ? 'left' : 'right';
}
