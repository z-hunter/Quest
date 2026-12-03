import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScriptAPI } from '../../src/core/ScriptAPI';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { SceneManager } from '../../src/scene/SceneManager';
import { StateEventSystem } from '../../src/systems/StateEventSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('scene root components', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('persists independent root components and routes state scripts through the scene lifecycle', () => {
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    const fixture = createSceneFixture('root-test');
    const source = fixture.scene;
    source.components = [
      { type: 'State', id: 'alarm', valueType: 'boolean', initialValue: false, value: false },
      { type: 'VisualMod', modifiers: { brightness: 12 } },
    ];
    source.interactions = { 'state:alarm=true': 'scene.root-state' };
    const manager = new SceneManager(fixture.game as any);
    (fixture.game as any).sceneManager = manager;
    const restored = manager.dryRunInstantiateScene(
      source.id,
      JSON.parse(JSON.stringify(source.toJSON()))
    );
    const api = new ScriptAPI(fixture.game, restored);
    const script = vi.fn();
    ScriptRegistry.register('scene.root-state', script);

    expect(api.getState(restored, 'alarm')).toBe(false);
    expect(api.setState('scene', 'alarm', true)).toBe(true);
    expect(api.getState('root-test', 'alarm')).toBe(true);
    expect(script).toHaveBeenCalledWith(
      expect.objectContaining({ scene: restored, entity: restored })
    );
    expect(api.setVisualMod(restored, { modifiers: { blur: 3 } })).toBe(true);
    expect(api.setVisualMod('Walkbox', { enabled: false })).toBe(false);
    expect(restored.toJSON().components).toEqual([
      { type: 'State', id: 'alarm', valueType: 'boolean', initialValue: false, value: true },
      { type: 'VisualMod', modifiers: { brightness: 12, blur: 3 } },
    ]);
    expect(source.components[0]).toMatchObject({ value: false });
    expect((source.components[1] as any).modifiers).toEqual({ brightness: 12 });

    ScriptRegistry.stop('scene.root-state', restored.id);
    manager.dispose();
  });

  it('allows VisualMod patches on Walkboxes and does not let the root keyword shadow object names', () => {
    const fixture = createSceneFixture('visual-root');
    const walkbox = fixture.addWalkbox('Walkbox');
    walkbox.components = [{ type: 'VisualMod', modifiers: {} } as any];
    const namedSceneObject = fixture.addEntity('scene', {
      components: [{ type: 'State', id: 'lamp', valueType: 'number', initialValue: 1, value: 1 }],
    });
    const api = new ScriptAPI(fixture.game as any, fixture.scene);

    expect(api.setVisualMod(walkbox, { enabled: false })).toBe(true);
    expect(api.getState('scene', 'lamp')).toBe(1);
    expect(api.setState('scene', 'lamp', 2)).toBe(true);
    expect(api.getState(namedSceneObject, 'lamp')).toBe(2);
  });

  it('dispatches scene root state scripts when scene state events are initialized', () => {
    const fixture = createSceneFixture('root-load-events');
    fixture.scene.components = [
      { type: 'State', id: 'ready', valueType: 'boolean', initialValue: true, value: true },
    ];
    fixture.scene.interactions = { 'state:ready': 'scene.root-load' };
    const script = vi.fn();
    ScriptRegistry.register('scene.root-load', script);

    expect(StateEventSystem.dispatchSceneStateEvents(fixture.game, fixture.scene)).toContain(
      'scene.root-load'
    );
    expect(script).toHaveBeenCalledWith(
      expect.objectContaining({ scene: fixture.scene, entity: fixture.scene })
    );
    ScriptRegistry.stop('scene.root-load', fixture.scene.id);
  });
});
