import { describe, it, expect, vi } from 'vitest';
import { createSceneFixture } from '../fixtures/sceneFactory';
import { Actor } from '../../src/entities/Actor';
import { SceneManager } from '../../src/scene/SceneManager';

describe('Scene Cache Eviction', () => {
  function createTightCache() {
    const fixture = createSceneFixture('start');
    const player = fixture.addPlayer();
    const next = fixture.addScene('next');
    const registry = vi.spyOn(SceneManager.prototype, 'refreshSceneRegistry').mockResolvedValue();
    const manager = new SceneManager(fixture.game);
    registry.mockRestore();
    fixture.game.sceneManager = manager;
    fixture.game.textAssets.preloadScene = async () => {};
    manager.currentScene = fixture.scene;
    manager.addScene(fixture.scene);
    manager.syncSceneRegistration(next, undefined, next.toJSON());
    manager['sceneCacheBudget'] = 1;
    return { manager, player, next, ...fixture };
  }

  it('moves the player into the cached destination and releases the previous scene', async () => {
    const { manager, player, scene, next } = createTightCache();
    const destination = manager.transferActorToScene(player, next.id, { activateScene: true });
    await manager.waitForTextAssets(next.id);

    expect(destination).not.toBeNull();
    expect(manager.currentScene).toBe(destination);
    expect(player.scene).toBe(destination);
    expect(manager.scenes.get(next.id)).toBe(destination);
    expect(manager.scenes.has(scene.id)).toBe(false);
  });

  it('releases a destination after an interrupted switch even with pending texture estimates', async () => {
    const { manager, player, scene, next, game } = createTightCache();
    await Promise.resolve();
    vi.spyOn(game.assets, 'estimateSpritesTextureBytes').mockReturnValue(new Promise(() => {}));
    vi.spyOn(manager, 'transferActorToScene').mockImplementation(() => {
      expect(manager.scenes.has(next.id)).toBe(true);
      throw new Error('transfer interrupted');
    });

    expect(() => manager.switchTo(next.id, player)).toThrow('transfer interrupted');
    await Promise.resolve();
    expect(manager.currentScene).toBe(scene);
    expect(manager.scenes.get(scene.id)).toBe(scene);
    expect(manager.scenes.has(next.id)).toBe(false);
  });

  it('ignores a late texture estimate for a replaced scene with the same id', async () => {
    const { manager, game, scene, addScene } = createTightCache();
    await Promise.resolve();
    const estimate = { bytes: 2048, count: 1, imagePaths: ['old.png'] };
    let finish!: (value: typeof estimate) => void;
    vi.spyOn(game.assets, 'estimateSpritesTextureBytes').mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const pending = manager['refreshSceneFootprint'](scene.id);
    const replacement = addScene(scene.id);
    manager.addScene(replacement);
    manager.switchTo(replacement.id);
    finish(estimate);
    await pending;

    expect(manager.currentScene).toBe(replacement);
    expect(manager.sceneRegistry.get(scene.id)?.textureBytes).toBe(0);
  });

  it('preloads only direct portal scenes asynchronously and ignores stale requests', async () => {
    vi.useFakeTimers();
    const fixture = createSceneFixture('source');
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    manager.currentScene = fixture.scene;
    fixture.addEntity('door', {
      components: [{ type: 'Portal', targetSceneId: 'target', targetPortalId: 'back' }] as any,
    });
    let release!: () => void;
    (manager as any).registryReady = new Promise<void>((resolve) => {
      release = resolve;
    });
    const load = vi.spyOn(manager as any, 'ensureSceneLoaded').mockReturnValue(null);
    (manager as any).preloadPortalScenes(fixture.scene);
    expect(load).not.toHaveBeenCalled();
    release();
    await Promise.resolve();
    await vi.runAllTimersAsync();
    expect(load).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledWith('target');

    (manager as any).registryReady = new Promise<void>((resolve) => {
      release = resolve;
    });
    (manager as any).preloadPortalScenes(fixture.scene);
    manager.currentScene = fixture.addScene('new-current');
    load.mockClear();
    release();
    await Promise.resolve();
    expect(load).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('preserves autonomous NPC scenes when over soft budget but under hard budget threshold', () => {
    const fixture = createSceneFixture('current_scene');
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    manager.currentScene = fixture.scene;
    (manager as any).sceneCacheBudget = 100;

    // Normal scene (no autonomous NPCs)
    const normalScene = fixture.addScene('normal_scene', 'Normal Scene');
    (manager as any).cacheScene(normalScene, false);
    const normalMeta = (manager as any).sceneCacheMeta.get('normal_scene');
    if (normalMeta) {
      normalMeta.graphWeightUnits = 60;
      normalMeta.totalWeightUnits = 60;
      normalMeta.lastAccessed = Date.now() - 2000;
    }

    // Autonomous NPC scene
    const autoScene = fixture.addScene('auto_scene', 'Auto Scene');
    const autoNpc = new Actor(fixture.game, 0, 0, 10, 10, 'npc_1');
    autoNpc.disabled = false;
    autoNpc.isPlayer = false;
    autoNpc.components = [{ type: 'NPC', enabled: true }];
    autoScene.addEntity(autoNpc);

    (manager as any).cacheScene(autoScene, false);
    const autoMeta = (manager as any).sceneCacheMeta.get('auto_scene');
    if (autoMeta) {
      autoMeta.graphWeightUnits = 60;
      autoMeta.totalWeightUnits = 60;
      autoMeta.lastAccessed = Date.now() - 1000;
    }

    // Total memory = 60 + 60 = 120 (budget = 100, hard limit = 150)
    (manager as any).evictScenesIfNeeded();

    // normalScene should be evicted, autoScene should remain cached
    expect(manager.scenes.has('normal_scene')).toBe(false);
    expect(manager.scenes.has('auto_scene')).toBe(true);
  });

  it('evicts eligible autonomous NPC scenes in LRU order when exceeding hard over-budget threshold', () => {
    const fixture = createSceneFixture('current_scene');
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    manager.currentScene = fixture.scene;
    (manager as any).sceneCacheBudget = 100;

    // Older autonomous scene
    const autoSceneOld = fixture.addScene('auto_scene_old', 'Auto Scene Old');
    const npcOld = new Actor(fixture.game, 0, 0, 10, 10, 'npc_old');
    npcOld.disabled = false;
    npcOld.isPlayer = false;
    npcOld.components = [{ type: 'NPC', enabled: true }];
    autoSceneOld.addEntity(npcOld);

    (manager as any).cacheScene(autoSceneOld, false);
    const oldMeta = (manager as any).sceneCacheMeta.get('auto_scene_old');
    if (oldMeta) {
      oldMeta.graphWeightUnits = 100;
      oldMeta.totalWeightUnits = 100;
      oldMeta.lastAccessed = Date.now() - 5000;
    }

    // Newer autonomous scene
    const autoSceneNew = fixture.addScene('auto_scene_new', 'Auto Scene New');
    const npcNew = new Actor(fixture.game, 0, 0, 10, 10, 'npc_new');
    npcNew.disabled = false;
    npcNew.isPlayer = false;
    npcNew.components = [{ type: 'NPC', enabled: true }];
    autoSceneNew.addEntity(npcNew);

    (manager as any).cacheScene(autoSceneNew, false);
    const newMeta = (manager as any).sceneCacheMeta.get('auto_scene_new');
    if (newMeta) {
      newMeta.graphWeightUnits = 100;
      newMeta.totalWeightUnits = 100;
      newMeta.lastAccessed = Date.now() - 1000;
    }

    // Total memory = 200 (budget = 100, hard limit = 150) -> Exceeds hard limit
    (manager as any).evictScenesIfNeeded();

    // Older autonomous scene should be evicted first (LRU), newer auto scene remains
    expect(manager.scenes.has('auto_scene_old')).toBe(false);
    expect(manager.scenes.has('auto_scene_new')).toBe(true);
    expect((manager as any).sceneRuntimeSnapshots.has('auto_scene_old')).toBe(true);
  });

  it('never evicts current or pinned scenes even when exceeding hard over-budget threshold', () => {
    const fixture = createSceneFixture('current_scene');
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    manager.currentScene = fixture.scene;
    (manager as any).sceneCacheBudget = 50;

    (manager as any).cacheScene(fixture.scene, false);
    const currentMeta = (manager as any).sceneCacheMeta.get('current_scene');
    if (currentMeta) {
      currentMeta.graphWeightUnits = 100;
      currentMeta.totalWeightUnits = 100;
      currentMeta.lastAccessed = Date.now();
      currentMeta.pinned = false;
    }

    // Pinned autonomous scene
    const pinnedScene = fixture.addScene('pinned_scene', 'Pinned Scene');
    const npcPinned = new Actor(fixture.game, 0, 0, 10, 10, 'npc_pinned');
    npcPinned.disabled = false;
    npcPinned.isPlayer = false;
    npcPinned.components = [{ type: 'NPC', enabled: true }];
    pinnedScene.addEntity(npcPinned);

    (manager as any).cacheScene(pinnedScene, true);
    const pinnedMeta = (manager as any).sceneCacheMeta.get('pinned_scene');
    if (pinnedMeta) {
      pinnedMeta.graphWeightUnits = 100;
      pinnedMeta.totalWeightUnits = 100;
      pinnedMeta.lastAccessed = Date.now() - 10000;
      pinnedMeta.pinned = true;
    }

    // Total memory = 200 (budget = 50, hard limit = 75)
    (manager as any).evictScenesIfNeeded();

    // Current and pinned scenes must be protected
    expect(manager.scenes.has('current_scene')).toBe(true);
    expect(manager.scenes.has('pinned_scene')).toBe(true);
  });
});
