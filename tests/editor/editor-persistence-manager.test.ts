import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { saveProjectFile, readProjectFileExisting } = vi.hoisted(() => ({
  saveProjectFile: vi.fn(),
  readProjectFileExisting: vi.fn(),
}));
vi.mock('../../src/platform/fileApi', () => ({
  saveProjectFile,
  isTauriRuntime: () => false,
  readProjectFileExisting,
}));

import { EditorPersistenceManager } from '../../src/tools/editor/EditorPersistenceManager';
import { SceneManager } from '../../src/scene/SceneManager';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('EditorPersistenceManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('saves a scene with spatial validation errors after showing the warning', async () => {
    const requestChoiceDialog = vi.fn().mockResolvedValue('ok');
    const scene = {
      id: 'room',
      name: 'Room',
      filename: 'room',
      getAllSceneObjects: () => [
        { name: 'Miles', spatial: { parentNodeId: 'Quad_650' }, components: [] },
      ],
      toJSON: () => ({ id: 'room' }),
    };
    const editor: any = {
      game: {
        sceneManager: {
          currentScene: scene,
          syncSceneRegistration: vi.fn(),
        },
        textAssets: {
          carrySceneAssetIfNeeded: vi.fn(),
          getResolvedObjectField: vi.fn(() => null),
        },
        requestChoiceDialog,
        showNotification: vi.fn(),
      },
      undoManager: { markSaved: vi.fn() },
    };
    const manager = new EditorPersistenceManager(editor);

    const saved = await manager.performSaveScene('room', 'room');

    expect(requestChoiceDialog).toHaveBeenCalledWith(
      'Validation Errors',
      expect.stringContaining(
        "Scene has 1 spatial validation error(s) and will be saved anyway:\n\n- Miles: Miles references missing spatial parent 'Quad_650'."
      ),
      [{ id: 'ok', label: 'OK', variant: 'primary' }]
    );
    expect(saveProjectFile).toHaveBeenCalledWith('public/scenes/room.json', '{\n  "id": "room"\n}');
    expect(saved).toBe(true);
    expect(editor.undoManager.markSaved).toHaveBeenCalled();
  });

  it('persists the reverse Portal link without overwriting unrelated target scene data', async () => {
    const fixture = createSceneFixture('a');
    const source = fixture.addEntity('door-a', {
      components: [{ type: 'Portal', targetSceneId: 'b', targetPortalId: 'door-b' }] as any,
    });
    const target = fixture.addScene('b');
    const targetObject = {
      name: 'door-b',
      components: [{ type: 'Portal', targetSceneId: 'a', targetPortalId: 'door-a' }],
    };
    fixture.game.sceneManager.sceneRegistry.get('b')!.sourceData = { entities: [targetObject] };
    readProjectFileExisting.mockResolvedValue(
      JSON.stringify({
        custom: 'preserve',
        entities: [
          {
            name: 'door-b',
            components: [{ type: 'Portal', targetSceneId: '', targetPortalId: '' }],
          },
        ],
      })
    );
    fixture.game.sceneManager.syncSceneRegistration = vi.fn();
    fixture.game.textAssets.carrySceneAssetIfNeeded = vi.fn();
    const manager = new EditorPersistenceManager({
      game: fixture.game,
      undoManager: { markSaved: vi.fn() },
    } as any);
    manager.stagePortalLink(fixture.scene.id, source.name, target.id, 'door-b');
    expect(await manager.performSaveScene('a', 'a')).toBe(true);
    const saved = JSON.parse(
      saveProjectFile.mock.calls.find((call) => call[0] === 'public/scenes/b.json')![1]
    );
    expect(saved.custom).toBe('preserve');
    expect(saved.entities[0].components[0]).toMatchObject({
      targetSceneId: 'a',
      targetPortalId: 'door-a',
    });
  });

  it('saves a real scene with an orphaned spatial parent using Scene.toJSON', async () => {
    const fixture = createSceneFixture('corridor');
    const miles = fixture.addEntity('Miles');
    miles.spatial = { parentNodeId: 'Quad_650' };
    fixture.game.sceneManager.syncSceneRegistration = vi.fn();
    fixture.game.textAssets.carrySceneAssetIfNeeded = vi.fn();
    fixture.game.editor.refreshHierarchy = vi.fn();
    fixture.game.requestChoiceDialog = vi.fn().mockResolvedValue('ok');
    const editor: any = {
      game: fixture.game,
      undoManager: { markSaved: vi.fn() },
    };
    const manager = new EditorPersistenceManager(editor);

    const saved = await manager.performSaveScene('corridor', 'corridor');

    expect(saved).toBe(true);
    expect(saveProjectFile).toHaveBeenCalledOnce();
    const serialized = JSON.parse(saveProjectFile.mock.calls[0][1]);
    expect(serialized.entities.find((entity: any) => entity.name === 'Miles').spatial).toEqual({
      parentNodeId: 'Quad_650',
    });
  });

  it('retains the saved object when the actual scene loader encounters its missing parent', async () => {
    const fixture = createSceneFixture('corridor');
    const miles = fixture.addEntity('Miles');
    miles.spatial = { parentNodeId: 'Quad_650' };
    fixture.game.sceneManager.currentScene = fixture.scene;
    fixture.game.sceneManager.syncSceneRegistration = vi.fn();
    fixture.game.textAssets.carrySceneAssetIfNeeded = vi.fn();
    fixture.game.editor.refreshHierarchy = vi.fn();
    fixture.game.requestChoiceDialog = vi.fn().mockResolvedValue('ok');
    const persistence = new EditorPersistenceManager({
      game: fixture.game,
      undoManager: { markSaved: vi.fn() },
    } as any);

    expect(await persistence.performSaveScene('corridor', 'corridor')).toBe(true);
    const savedScene = JSON.parse(saveProjectFile.mock.calls[0][1]);
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    vi.spyOn(SceneManager.prototype as any, 'preloadSwitchSounds').mockResolvedValue(undefined);
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneFootprint').mockResolvedValue(undefined);
    fixture.game.textAssets.preloadScene = vi.fn().mockResolvedValue(undefined);
    const manager = new SceneManager(fixture.game as any);
    (fixture.game as any).sceneManager = manager;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => savedScene }));

    await manager.loadScene('corridor.json', false);

    expect(manager.currentScene?.findEntity('Miles')).toBeTruthy();
  });
});
