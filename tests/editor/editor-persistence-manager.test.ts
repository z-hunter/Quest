import { beforeEach, describe, expect, it, vi } from 'vitest';

const { saveProjectFile } = vi.hoisted(() => ({ saveProjectFile: vi.fn() }));
vi.mock('../../src/platform/fileApi', () => ({ saveProjectFile }));

import { EditorPersistenceManager } from '../../src/tools/editor/EditorPersistenceManager';

describe('EditorPersistenceManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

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
});
