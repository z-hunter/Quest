import { afterEach, describe, expect, it } from 'vitest';
import { EditorSelectionManager } from '../../src/tools/editor/EditorSelectionManager';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';

const testNavigator =
  globalThis.navigator ??
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} }).navigator;

function fixture() {
  const scene: any = {
    entities: [],
    folders: [],
    walkbox: [],
    triggerboxes: [],
    camera: { x: 0, y: 0, zoom: 1 },
  };
  const game: any = {
    sceneManager: { currentScene: scene, exposeEntitiesToWindow() {} },
    textAssets: { duplicateObjectAssetIfExists: async () => {} },
  };
  scene.game = game;
  const editor: any = {
    game,
    selectedObject: null,
    saveUndoState() {},
    getMouseWorldPosIfOverCanvas: () => null,
    updateUIFromObject() {},
    refreshHierarchy() {},
    createObjectFromData(data: any) {
      const object =
        data.type === 'Quad' ? QuadObject.fromJSON(game, data) : Entity.fromJSON(game, data);
      scene.entities.push(object);
      object.scene = scene;
      return object;
    },
  };
  const manager = new EditorSelectionManager(editor);
  editor.selectionManager = manager;
  return { scene, game, editor, manager };
}

function mirrorHost(game: any, targetName: string) {
  const host = new Entity(game, 0, 0, 10, 10, 'MirrorHost');
  host.components = [
    {
      type: 'Mirror',
      viewport: {
        kind: 'manual',
        vertices: [
          { x: 0, y: 0, p: 1, binding: { type: 'vertex', targetName, index: 0 } },
          { x: 1, y: 0, p: 1, binding: { type: 'grid', targetName, gridU: 0.25, gridV: 0.75 } },
          { x: 1, y: 1, p: 1 },
          { x: 0, y: 1, p: 1 },
        ],
      },
      opticalPlane: { kind: 'linkedQuad', targetName },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    } as any,
  ];
  return host;
}

describe('Mirror references through editor transfers', () => {
  const clipboardDescriptor = Object.getOwnPropertyDescriptor(testNavigator, 'clipboard');
  afterEach(() => {
    if (clipboardDescriptor) Object.defineProperty(testNavigator, 'clipboard', clipboardDescriptor);
    else Reflect.deleteProperty(testNavigator, 'clipboard');
  });

  it('remaps linked targets through clipboard copy/paste payloads', async () => {
    const { scene, game, manager } = fixture();
    const target = new QuadObject(game, 'MirrorTarget');
    const host = mirrorHost(game, target.name);
    scene.entities.push(target, host);
    manager.setMultiSelection([target, host]);

    let copiedText = '';
    Object.defineProperty(testNavigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          copiedText = text;
        },
      },
    });
    manager.copySelectionToClipboard();
    await manager.processPasteData(copiedText);
    const copiedTarget = scene.entities.find((object: any) =>
      object.name.startsWith('MirrorTarget_')
    );
    const copiedHost = scene.entities.find((object: any) => object.name.startsWith('MirrorHost_'));
    expect(copiedHost.components[0].viewport.vertices[0].binding).toEqual({
      type: 'vertex',
      targetName: copiedTarget.name,
      index: 0,
    });
    expect(copiedHost.components[0].viewport.vertices[1].binding).toEqual({
      type: 'grid',
      targetName: copiedTarget.name,
      gridU: 0.25,
      gridV: 0.75,
    });
    expect(copiedHost.components[0].opticalPlane.targetName).toBe(copiedTarget.name);
  });

  it('remaps linked targets through the group prefab payload shape', () => {
    const { scene, game, manager } = fixture();
    const target = new QuadObject(game, 'MirrorTarget');
    const host = mirrorHost(game, target.name);
    scene.entities.push(target, host);
    manager.setMultiSelection([target, host]);

    const saved = manager.buildSelectionPayload('prefab-save')!;
    const prefab = { ...saved, kind: 'group_prefab' };
    const created = manager.instantiateFromSerializedData(prefab, {
      preferCursor: false,
      preserveOriginalPosition: true,
    }) as any[];
    const copiedTarget = created.find((object) => object.name.startsWith('MirrorTarget_'));
    const copiedHost = created.find((object) => object.name.startsWith('MirrorHost_'));
    expect(copiedHost.components[0].viewport.vertices[0].binding.targetName).toBe(
      copiedTarget.name
    );
    expect(copiedHost.components[0].viewport.vertices[1].binding.targetName).toBe(
      copiedTarget.name
    );
    expect(copiedHost.components[0].opticalPlane.targetName).toBe(copiedTarget.name);
  });
});
