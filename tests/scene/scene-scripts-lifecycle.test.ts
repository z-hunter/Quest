import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { SceneManager } from '../../src/scene/SceneManager';
import { createJsonDelta } from '../../src/systems/saveState';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('scene script lifecycle', () => {
  const useRuntimeSceneManager = (fixture: ReturnType<typeof createSceneFixture>) => {
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    (fixture.game.textAssets as any).preloadScene = async () => {};
    (fixture.game.editor as any).refreshHierarchy = () => {};
    const manager = new SceneManager(fixture.game as any);
    (fixture.game as any).sceneManager = manager;
    manager.currentScene = null;
    manager.addScene(fixture.scene);
    return manager;
  };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not activate a scene whose load finishes after disposal', async () => {
    const fixture = createSceneFixture('intro');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = { firstEnter: 'lifecycle.disposed-enter' };
    const script = vi.fn();
    ScriptRegistry.register('lifecycle.disposed-enter', script);
    let finishFetch!: (response: Response) => void;
    const fetchScene = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finishFetch = resolve;
        })
    );
    vi.stubGlobal('fetch', fetchScene);

    const load = manager.loadScene('intro.json');
    await vi.waitFor(() => expect(fetchScene).toHaveBeenCalledOnce());
    manager.dispose();
    finishFetch(new Response(JSON.stringify(fixture.scene.toJSON())));
    await load;

    expect(manager.currentScene).toBeNull();
    expect(script).not.toHaveBeenCalled();
  });

  it('runs gameStart before firstEnter once on initial player activation', () => {
    const fixture = createSceneFixture('intro');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = { gameStart: 'lifecycle.start', firstEnter: 'lifecycle.enter' };
    const calls: string[] = [];
    ScriptRegistry.register('lifecycle.start', () => calls.push('gameStart'));
    ScriptRegistry.register('lifecycle.enter', () => calls.push('firstEnter'));

    manager.switchTo('intro');
    manager.switchTo('intro');

    expect(calls).toEqual(['gameStart', 'firstEnter']);
    expect(manager.getSceneScriptProgress()).toEqual({
      gameStarted: true,
      firstEnteredSceneIds: ['intro'],
      completedGameStartSceneIds: ['intro'],
    });
  });

  it('retries failed firstEnter on a later gameplay activation but only attempts gameStart once', () => {
    const fixture = createSceneFixture('retry-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = {
      gameStart: 'lifecycle.failed-start',
      firstEnter: 'lifecycle.retry-enter',
    };
    let startCalls = 0;
    let enterCalls = 0;
    ScriptRegistry.register('lifecycle.failed-start', () => {
      startCalls += 1;
      throw new Error('start failed');
    });
    ScriptRegistry.register('lifecycle.retry-enter', () => {
      enterCalls += 1;
      if (enterCalls === 1) throw new Error('enter failed');
    });

    manager.switchTo('retry-room');
    manager.switchTo('retry-room');

    expect(startCalls).toBe(1);
    expect(enterCalls).toBe(2);
    expect(manager.getSceneScriptProgress()).toEqual({
      gameStarted: true,
      firstEnteredSceneIds: ['retry-room'],
      completedGameStartSceneIds: [],
    });
  });

  it('does not retry a firstEnter script after it returns a promise', async () => {
    const fixture = createSceneFixture('async-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = { firstEnter: 'lifecycle.async-enter' };
    let calls = 0;
    let finish!: () => void;
    ScriptRegistry.register('lifecycle.async-enter', () => {
      calls += 1;
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });

    manager.switchTo('async-room');
    manager.switchTo('async-room');
    finish();
    await Promise.resolve();
    manager.switchTo('async-room');

    expect(calls).toBe(1);
    expect(manager.getSceneScriptProgress().firstEnteredSceneIds).not.toContain('async-room');
  });

  it('does not run firstEnter reentrantly before gameStart finishes', () => {
    const fixture = createSceneFixture('reentrant-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = {
      gameStart: 'lifecycle.reentrant-start',
      firstEnter: 'lifecycle.reentrant-enter',
    };
    const calls: string[] = [];
    ScriptRegistry.register('lifecycle.reentrant-start', () => {
      calls.push('start-begin');
      manager.switchTo('reentrant-room');
      calls.push('start-end');
    });
    ScriptRegistry.register('lifecycle.reentrant-enter', () => calls.push('firstEnter'));

    manager.switchTo('reentrant-room');

    expect(calls).toEqual(['start-begin', 'start-end', 'firstEnter']);
  });

  it('skips firstEnter when gameStart switches to another scene', () => {
    const fixture = createSceneFixture('start-switch-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    const next = fixture.addScene('start-next-room');
    manager.addScene(next);
    next.player = fixture.scene.player;
    fixture.scene.scripts = {
      gameStart: 'lifecycle.switch-start',
      firstEnter: 'lifecycle.skipped-enter',
    };
    const enter = vi.fn();
    const order: string[] = [];
    const destinationEnter = vi.fn(() => order.push('destination-enter'));
    ScriptRegistry.register('lifecycle.switch-start', () => {
      order.push('start-begin');
      manager.switchTo('start-next-room');
      order.push('start-end');
    });
    ScriptRegistry.register('lifecycle.skipped-enter', enter);
    next.scripts = { firstEnter: 'lifecycle.destination-enter' };
    ScriptRegistry.register('lifecycle.destination-enter', destinationEnter);

    manager.switchTo('start-switch-room');

    expect(manager.currentScene).toBe(next);
    expect(enter).not.toHaveBeenCalled();
    expect(order).toEqual(['start-begin', 'start-end', 'destination-enter']);
  });

  it('does not activate scripts from a scene-change callback during restore', () => {
    const fixture = createSceneFixture('restore-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = { firstEnter: 'lifecycle.restore-enter' };
    const enter = vi.fn();
    ScriptRegistry.register('lifecycle.restore-enter', enter);
    fixture.game.onSceneChange = () => manager.activateCurrentSceneScripts();

    manager.restoreSavedScenes(
      [{ id: 'restore-room', path: 'restore-room.json', data: fixture.scene.toJSON() }],
      'restore-room'
    );

    expect(enter).not.toHaveBeenCalled();
  });

  it('does not finalize a scene after its lifecycle script switches away', () => {
    const fixture = createSceneFixture('switching-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    const next = fixture.addScene('next-room');
    manager.addScene(next);
    fixture.scene.scripts = { firstEnter: 'lifecycle.switch-away' };
    ScriptRegistry.register('lifecycle.switch-away', () => manager.switchTo('next-room'));
    const changed: string[] = [];
    fixture.game.onSceneChange = (name: string) => changed.push(name);

    manager.switchTo('switching-room');

    expect(manager.currentScene).toBe(next);
    expect(changed).toEqual(['next-room']);
  });

  it('defers lifecycle scripts while the editor is open until play resumes', () => {
    const fixture = createSceneFixture('editor-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = { firstEnter: 'lifecycle.editor-enter' };
    let calls = 0;
    ScriptRegistry.register('lifecycle.editor-enter', () => calls++);
    fixture.game.editor.enabled = true;

    manager.switchTo('editor-room');
    expect(calls).toBe(0);
    expect(manager.getSceneScriptProgress().gameStarted).toBe(false);

    fixture.game.editor.enabled = false;
    manager.activateCurrentSceneScripts();
    expect(calls).toBe(1);
    expect(manager.getSceneScriptProgress().firstEnteredSceneIds).toEqual(['editor-room']);
  });

  it('defers lifecycle scripts while the requested editor is still loading', () => {
    const fixture = createSceneFixture('loading-editor-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = { firstEnter: 'lifecycle.loading-editor-enter' };
    const enter = vi.fn();
    ScriptRegistry.register('lifecycle.loading-editor-enter', enter);
    let editorRequested = true;
    Object.defineProperty(fixture.game, 'isEditorModeRequested', { get: () => editorRequested });

    manager.switchTo('loading-editor-room');
    manager.activateCurrentSceneScripts();
    expect(enter).not.toHaveBeenCalled();
    expect(manager.getSceneScriptProgress().gameStarted).toBe(false);

    editorRequested = false;
    manager.activateCurrentSceneScripts();
    expect(enter).toHaveBeenCalledOnce();
    expect(manager.getSceneScriptProgress().firstEnteredSceneIds).toEqual(['loading-editor-room']);
  });

  it('dispatches Script Event scene-enter handlers in the editor once per scene activation', () => {
    const fixture = createSceneFixture('editor-event-room');
    const player = fixture.addPlayer();
    player.interactions = { onactormove: 'lifecycle.editor-event' };
    const manager = useRuntimeSceneManager(fixture);
    const onSceneEnter = vi.fn();
    ScriptRegistry.onSceneEnter('lifecycle.editor-event', onSceneEnter);
    fixture.game.editor.enabled = true;

    manager.switchTo('editor-event-room');
    manager.update(16);
    expect(onSceneEnter).toHaveBeenCalledOnce();
    expect(manager.getSceneScriptProgress().gameStarted).toBe(false);

    fixture.game.editor.enabled = false;
    manager.activateCurrentSceneScripts();
    manager.update(16);
    expect(onSceneEnter).toHaveBeenCalledOnce();
  });

  it('keeps progress through scene eviction and save restore, including legacy saves', () => {
    const fixture = createSceneFixture('persistent-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    fixture.scene.scripts = { firstEnter: 'lifecycle.persist-enter' };
    let calls = 0;
    ScriptRegistry.register('lifecycle.persist-enter', () => calls++);
    manager.switchTo('persistent-room');
    const away = fixture.addScene('away-room');
    manager.addScene(away);
    manager.switchTo('away-room');
    (manager as any).evictScene('persistent-room');
    manager.switchTo('persistent-room');

    expect(calls).toBe(1);
    const savedData = manager.currentScene!.toJSON();
    manager.restoreSavedScenes(
      [{ id: 'persistent-room', path: 'persistent-room.json', data: savedData }],
      'persistent-room',
      manager.getSceneScriptProgress()
    );
    expect(calls).toBe(1);

    const legacyData = {
      ...savedData,
      id: 'legacy-room',
      scripts: { firstEnter: 'lifecycle.persist-enter' },
    };
    manager.restoreSavedScenes(
      [{ id: 'legacy-room', path: 'legacy-room.json', data: legacyData }],
      'legacy-room'
    );
    manager.switchTo('legacy-room');
    expect(calls).toBe(1);
    expect(manager.getSceneScriptProgress()).toEqual({
      gameStarted: true,
      firstEnteredSceneIds: ['legacy-room'],
      completedGameStartSceneIds: [],
    });
  });

  it('keeps firstEnter runtime mutations out of the authored save baseline', async () => {
    const fixture = createSceneFixture('baseline-room');
    fixture.addPlayer();
    const manager = useRuntimeSceneManager(fixture);
    const data = fixture.scene.toJSON();
    data.scripts = { firstEnter: 'lifecycle.mutate-scene' };
    ScriptRegistry.register('lifecycle.mutate-scene', ({ scene }) => {
      scene!.name = 'Runtime name';
      scene!.scripts = undefined;
    });

    await manager.loadSceneData(data, 'baseline-room', 'baseline-room.json');

    const source = manager.getSaveSceneSources().find(({ id }) => id === 'baseline-room');
    expect(source?.authored.name).toBe('Test Scene');
    expect(source?.authored.scripts).toEqual({ firstEnter: 'lifecycle.mutate-scene' });
    expect(source?.current.name).toBe('Runtime name');
    expect(source?.current.scripts).toBeUndefined();
    expect(createJsonDelta(source?.authored, source?.current)).toMatchObject({
      kind: 'object',
      fields: { name: { kind: 'replace', value: 'Runtime name' } },
    });
  });

  it('starts text and audio preloads together and waits for both before refreshing the editor', async () => {
    const fixture = createSceneFixture('preload-room');
    const manager = useRuntimeSceneManager(fixture);
    const audio = Promise.withResolvers<void>();
    const text = Promise.withResolvers<void>();
    const preloadAudio = vi
      .spyOn(manager as any, 'preloadSwitchSounds')
      .mockReturnValue(audio.promise);
    const preloadText = vi
      .spyOn(fixture.game.textAssets, 'preloadScene')
      .mockReturnValue(text.promise);
    const refresh = vi.spyOn(fixture.game.editor as any, 'refreshHierarchy');

    const load = manager.loadSceneData(fixture.scene.toJSON(), 'preload-room');

    expect(preloadAudio).toHaveBeenCalledOnce();
    expect(preloadText).toHaveBeenCalledOnce();
    text.resolve();
    await text.promise;
    expect(refresh).not.toHaveBeenCalled();

    audio.resolve();
    await load;
    expect(refresh).toHaveBeenCalledOnce();
  });
});
