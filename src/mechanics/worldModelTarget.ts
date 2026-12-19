import type { Scene } from '../scene/Scene';
import type { SceneObject } from '../entities/SceneObject';
import type { IGame } from '../core/IGame';

export function resolveWorldModelTarget(
  game: Pick<IGame, 'inventoryManager'>,
  scene: Scene | undefined,
  sourceData: any,
  objectId: string | undefined
): { object: any; coordinates: { x: number; y: number } | undefined } {
  if (!objectId) return { object: undefined, coordinates: undefined };

  const object =
    scene?.getObjectByName(objectId) ||
    [
      ...(sourceData?.entities || []),
      ...(sourceData?.triggerboxes || []),
      ...(sourceData?.walkbox || []),
    ].find((candidate: any) => candidate?.name === objectId);
  if (!object) return { object, coordinates: undefined };

  if (typeof object.x === 'number' && typeof object.y === 'number') {
    return { object, coordinates: { x: object.x, y: object.y } };
  }

  const polygon = object.poly || object.vertices;
  if (Array.isArray(polygon) && polygon.length) {
    const total = polygon.reduce(
      (sum: { x: number; y: number }, point: { x: number; y: number }) => ({
        x: sum.x + point.x,
        y: sum.y + point.y,
      }),
      { x: 0, y: 0 }
    );
    return { object, coordinates: { x: total.x / polygon.length, y: total.y / polygon.length } };
  }

  const coordinates =
    scene && object.name
      ? game.inventoryManager.getSceneObjectReferencePoint(object as SceneObject)
      : undefined;
  return { object, coordinates };
}
