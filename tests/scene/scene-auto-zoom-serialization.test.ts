import { afterEach, describe, expect, it, vi } from 'vitest';
import { SceneManager } from '../../src/scene/SceneManager';
import { createSceneFixture } from '../fixtures/sceneFactory';

function managerFor(fixture: ReturnType<typeof createSceneFixture>) {
  const manager = new SceneManager(fixture.game as any);
  (fixture.game as any).sceneManager = manager;
  return manager;
}

describe('Scene auto zoom settings serialization', () => {
  afterEach(() => vi.restoreAllMocks());

  it('round-trips the auto zoom settings through scene data', () => {
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    const fixture = createSceneFixture();
    Object.assign(fixture.scene, {
      autoZoom: true,
      autoZoomMinHeight: 44,
      autoZoomMaxHeight: 132,
      autoZoomMin: 0.6,
      autoZoomMax: 1.8,
      autoZoomThreshold: 12,
    });

    const saved = fixture.scene.toJSON();
    const manager = managerFor(fixture);
    const loaded = manager.dryRunInstantiateScene('round-trip', saved);

    expect(saved).toMatchObject({
      autoZoom: true,
      autoZoomMinHeight: 44,
      autoZoomMaxHeight: 132,
      autoZoomMin: 0.6,
      autoZoomMax: 1.8,
      autoZoomThreshold: 12,
    });
    expect(loaded).toMatchObject({
      autoZoom: true,
      autoZoomMinHeight: 44,
      autoZoomMaxHeight: 132,
      autoZoomMin: 0.6,
      autoZoomMax: 1.8,
      autoZoomThreshold: 12,
    });
    manager.dispose();
  });

  it('uses defaults for scenes saved before auto zoom settings existed', () => {
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    const fixture = createSceneFixture();
    const oldData = fixture.scene.toJSON() as any;
    delete oldData.autoZoom;
    delete oldData.autoZoomMinHeight;
    delete oldData.autoZoomMaxHeight;
    delete oldData.autoZoomMin;
    delete oldData.autoZoomMax;
    delete oldData.autoZoomThreshold;

    const manager = managerFor(fixture);
    const loaded = manager.dryRunInstantiateScene('legacy', oldData);

    expect(loaded).toMatchObject({
      autoZoom: false,
      autoZoomMinHeight: 32,
      autoZoomMaxHeight: 96,
      autoZoomMin: 0.75,
      autoZoomMax: 1.5,
      autoZoomThreshold: 8,
    });
    manager.dispose();
  });

  it('falls back to default ranges when loaded auto zoom limits are invalid', () => {
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    const fixture = createSceneFixture();
    const invalidData = {
      ...fixture.scene.toJSON(),
      autoZoom: true,
      autoZoomMinHeight: 100,
      autoZoomMaxHeight: 40,
      autoZoomMin: 2,
      autoZoomMax: 1,
      autoZoomThreshold: -1,
    } as any;

    const manager = managerFor(fixture);
    const loaded = manager.dryRunInstantiateScene('invalid', invalidData);

    expect(loaded.autoZoom).toBe(true);
    expect(loaded).toMatchObject({
      autoZoomMinHeight: 32,
      autoZoomMaxHeight: 96,
      autoZoomMin: 0.75,
      autoZoomMax: 1.5,
      autoZoomThreshold: 8,
    });
    manager.dispose();
  });
});
