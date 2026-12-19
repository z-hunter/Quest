import { describe, expect, it, vi } from 'vitest';
import { resolveWorldModelTarget } from '../../src/mechanics/worldModelTarget';

describe('resolveWorldModelTarget', () => {
  it('uses the scene reference point when the target has no direct coordinates or polygon', () => {
    const target = { name: 'entry' };
    const referencePoint = { x: 24, y: 48 };
    const getSceneObjectReferencePoint = vi.fn(() => referencePoint);
    const game = {
      inventoryManager: { getSceneObjectReferencePoint },
    } as any;
    const scene = { getObjectByName: (name: string) => (name === 'entry' ? target : null) } as any;

    expect(resolveWorldModelTarget(game, scene, undefined, 'entry')).toEqual({
      object: target,
      coordinates: referencePoint,
    });
    expect(getSceneObjectReferencePoint).toHaveBeenCalledWith(target);
  });

  it('returns no target or coordinates when the identifier is missing', () => {
    const getSceneObjectReferencePoint = vi.fn();
    const game = { inventoryManager: { getSceneObjectReferencePoint } } as any;

    expect(resolveWorldModelTarget(game, undefined, undefined, undefined)).toEqual({
      object: undefined,
      coordinates: undefined,
    });
    expect(getSceneObjectReferencePoint).not.toHaveBeenCalled();
  });
});
