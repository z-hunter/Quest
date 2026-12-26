import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorSelectionManager } from '../../src/tools/editor/EditorSelectionManager';
import { EditorTransformManager } from '../../src/tools/editor/EditorTransformManager';
import { useEditorStore } from '../../src/store/editorStore';
import { Box3DObject, rotateAroundAxis } from '../../src/entities/Box3DObject';
import { QuadObject } from '../../src/entities/QuadObject';
import { Entity } from '../../src/entities/Entity';
import { Folder } from '../../src/entities/Folder';

function setup() {
  const scene: any = {
    entities: [],
    folders: [],
    walkbox: [],
    triggerboxes: [],
    camera: { x: 0, y: 0, zoom: 1 },
    box3dPerspective: 1,
  };
  const game: any = {
    sceneManager: { currentScene: scene, exposeEntitiesToWindow() {} },
    textAssets: { duplicateObjectAssetIfExists: async () => {} },
  };
  scene.game = game;
  const editor: any = {
    game,
    selectedObject: null,
    updateUIFromObject() {},
    refreshHierarchy() {},
    getMouseWorldPosIfOverCanvas: () => null,
    createObjectFromData(
      data: any,
      _x?: number,
      _y?: number,
      options?: { skipBoxFaces?: boolean }
    ) {
      let object: any;
      if (data.type === 'Box3D') {
        object = Box3DObject.fromJSON(game, data);
        scene.entities.push(object);
        if (!options?.skipBoxFaces)
          for (let index = 0; index < 6; index++) {
            const face = new QuadObject(game, `${object.name}_face_${index}`);
            face.box3dFaceIndex = index;
            face.spatial = { parentNodeId: object.name, relation: 'in' };
            scene.entities.push(face);
          }
      } else if (data.type === 'Quad') {
        object = QuadObject.fromJSON(game, data);
        scene.entities.push(object);
      } else if (data.type === 'Folder') {
        object = Folder.fromData(game, data);
        scene.folders.push(object);
      } else {
        object = Entity.fromJSON(game, data);
        scene.entities.push(object);
      }
      object.scene = scene;
      return object;
    },
  };
  return { scene, editor, manager: new EditorSelectionManager(editor) as any, game };
}

describe('Editor selection notifications', () => {
  const initialState = useEditorStore.getState();
  afterEach(() => {
    vi.unstubAllGlobals();
    useEditorStore.setState(initialState);
  });

  function setupNotifications() {
    const { editor, manager, scene, game } = setup();
    const first = new Entity(game, 10, 20, 10, 10, 'First');
    const second = new Entity(game, 30, 40, 10, 10, 'Second');
    scene.entities.push(first, second);
    game.editor = editor;
    editor.enabled = true;
    editor.selectionManager = manager;
    editor.updateUIFromObject = useEditorStore.getState().incrementObjectVersion;
    manager.selectedObject = first;
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback)
    );
    const flush = () => frames.splice(0).forEach((callback) => callback(0));
    return { editor, manager, game, first, second, flush };
  }

  it('publishes one synchronous version per group drag step with no frame echo', () => {
    const { editor, manager, game, first, second, flush } = setupNotifications();
    manager.setMultiSelection([first, second]);
    game.bufferCanvas = { width: 100, height: 100 };
    const transform = new EditorTransformManager(editor);
    transform.isDragging = true;
    const mouse = vi.spyOn(transform, 'getMousePos');
    const start = useEditorStore.getState().objectVersion;
    for (let step = 1; step <= 12; step++) {
      mouse.mockReturnValue({ x: 50 + step, y: 50 });
      transform.onMouseMove({} as MouseEvent);
      expect(useEditorStore.getState().objectVersion).toBe(start + step);
      flush();
      expect(useEditorStore.getState().objectVersion).toBe(start + step);
    }
    expect([first.x, second.x]).toEqual([22, 42]);
  });

  it('skips the pending coordinate notification after an inspector refresh', () => {
    const { first, editor, flush } = setupNotifications();
    const start = useEditorStore.getState().objectVersion;
    first.x++;
    editor.updateUIFromObject();
    flush();
    expect(useEditorStore.getState().objectVersion).toBe(start + 1);
  });

  it('still batches script edits made after a synchronous refresh in the same frame', () => {
    const { first, editor, flush } = setupNotifications();
    const start = useEditorStore.getState().objectVersion;
    first.x++;
    editor.updateUIFromObject();
    first.x++;
    first.y++;
    expect(useEditorStore.getState().objectVersion).toBe(start + 1);
    flush();
    expect(useEditorStore.getState().objectVersion).toBe(start + 2);
  });
});

describe('EditorSelectionManager hierarchy payload', () => {
  it('remaps Mirror targets when a scene selection is duplicated', () => {
    const { scene, manager, game } = setup();
    const source = new QuadObject(game, 'MirrorSource');
    const host = new Entity(game, 0, 0, 10, 10, 'MirrorHost');
    host.components = [
      {
        type: 'Mirror',
        viewport: { kind: 'linked', targetName: source.name },
        vertexMap: [0, 1, 2, 3],
        heightOffset: 0,
        reflectActors: true,
        reflectStatics: true,
        reflectQuads: true,
        renderScale: 1,
        updateMode: 'everyFrame',
      } as any,
    ];
    const boundHost = new Entity(game, 20, 0, 10, 10, 'BoundMirrorHost');
    boundHost.components = [
      {
        type: 'Mirror',
        viewport: {
          kind: 'manual',
          vertices: [
            { x: 0, y: 0, p: 1, binding: { type: 'vertex', targetName: source.name, index: 0 } },
            { x: 1, y: 0, p: 1 },
            { x: 1, y: 1, p: 1 },
            { x: 0, y: 1, p: 1 },
          ],
        },
        vertexMap: [0, 1, 2, 3],
        heightOffset: 0,
        reflectActors: true,
        reflectStatics: true,
        reflectQuads: true,
        renderScale: 1,
        updateMode: 'everyFrame',
      } as any,
    ];
    scene.entities.push(source, host, boundHost);
    const payload = {
      kind: 'group',
      version: 3,
      items: [source.toJSON(), host.toJSON(), boundHost.toJSON()],
      order: ['Quad:MirrorSource', 'Static:MirrorHost', 'Static:BoundMirrorHost'],
      rootKeys: ['Quad:MirrorSource', 'Static:MirrorHost', 'Static:BoundMirrorHost'],
      anchorKey: 'Quad:MirrorSource',
    };

    const created = manager.instantiateFromSerializedData(payload, {
      preferCursor: false,
      preserveOriginalPosition: true,
    }) as any[];
    const copiedSource = created.find((item) => item.name.startsWith('MirrorSource_'));
    const copiedHost = created.find((item) => item.name.startsWith('MirrorHost_'));
    const copiedBoundHost = created.find((item) => item.name.startsWith('BoundMirrorHost_'));

    expect(copiedHost.components[0].viewport.targetName).toBe(copiedSource.name);
    expect(copiedBoundHost.components[0].viewport.vertices[0].binding.targetName).toBe(
      copiedSource.name
    );
  });

  it('updates group positions and the inspector without refreshing the hierarchy on each move', () => {
    const { scene, editor, manager, game } = setup();
    const first = new Entity(game, 10, 20, 10, 10, 'First');
    const second = new Entity(game, 30, 40, 10, 10, 'Second');
    scene.entities.push(first, second);
    const refresh = vi.spyOn(editor, 'refreshHierarchy');
    manager.setMultiSelection([first, second]);
    expect(refresh).toHaveBeenCalledOnce();
    refresh.mockClear();
    const update = vi.spyOn(editor, 'updateUIFromObject');

    for (let step = 1; step <= 12; step++) {
      expect(manager.applyGroupTransform(step, -step, 1)).toBe(true);
      expect([first.x, first.y, second.x, second.y]).toEqual([
        10 + step,
        20 - step,
        30 + step,
        40 - step,
      ]);
    }
    expect(update).toHaveBeenCalledTimes(12);
    expect(refresh).not.toHaveBeenCalled();

    manager.applyGroupTransform(12, -12, 2);
    expect(refresh).toHaveBeenCalledOnce();
    manager.applyGroupTransform(13, -12, 2);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('copies a Box3D with exact managed faces and selects only the copied root', () => {
    const { scene, editor, manager, game } = setup();
    const box = new Box3DObject(game, 'Box');
    scene.entities.push(box);
    editor.selectedObject = box;
    for (let index = 0; index < 6; index++) {
      const face = new QuadObject(game, `Box_face_${index}`);
      face.box3dFaceIndex = index;
      face.spatial = { parentNodeId: 'Box', relation: 'in' };
      face.color = index === 2 ? '#123456' : '#888888';
      scene.entities.push(face);
    }
    const child = new Entity(game, 0, 0, 10, 10, 'Child');
    child.spatial = { parentNodeId: 'Box_face_2', relation: 'on' };
    scene.entities.push(child);

    const payload = manager.buildSelectionPayload('duplicate');
    expect(payload.rootKeys).toEqual(['Box3D:Box']);
    expect(payload.items).toHaveLength(8);
    const created = manager.instantiateFromSerializedData(payload, {
      preferCursor: false,
      preserveOriginalPosition: true,
    });
    const copiedBox = created.find((value: any) => value.type === 'Box3D');
    const copiedFaces = created.filter((value: any) => Number.isInteger(value.box3dFaceIndex));
    expect(copiedFaces).toHaveLength(6);
    expect(copiedFaces.map((face: any) => face.name)).toEqual(
      [0, 1, 2, 3, 4, 5].map((index) => `${copiedBox.name}_face_${index}`)
    );
    expect(copiedFaces.find((face: any) => face.box3dFaceIndex === 2).color).toBe('#123456');
    expect(copiedFaces.every((face: any) => face.spatial.parentNodeId === copiedBox.name)).toBe(
      true
    );
    expect(manager.getSelectedObjects()).toEqual([]);
    expect(editor.selectedObject).toBe(copiedBox);
  });

  it('recursively includes nested folders and spatial descendants once', () => {
    const { scene, editor, manager, game } = setup();
    const root = new Folder(game, 'Root');
    root.folderId = 'f_root';
    scene.folders.push(root);
    editor.selectedObject = root;
    const nested = new Folder(game, 'Nested');
    nested.folderId = 'f_nested';
    nested.folder = 'f_root';
    scene.folders.push(nested);
    const parent = new Entity(game, 0, 0, 10, 10, 'Parent');
    parent.folder = 'f_nested';
    scene.entities.push(parent);
    const child = new Entity(game, 0, 0, 10, 10, 'Child');
    child.spatial = { parentNodeId: 'Parent', relation: 'in' };
    scene.entities.push(child);
    const payload = manager.buildSelectionPayload('copy');
    expect(payload.rootKeys).toEqual(['Folder:Root']);
    expect(payload.items.map((item: any) => item.name)).toEqual([
      'Root',
      'Nested',
      'Parent',
      'Child',
    ]);
    const created = manager.instantiateFromSerializedData(payload, {
      preferCursor: false,
      preserveOriginalPosition: true,
    });
    const copiedRoot = created.find(
      (item: any) => item.type === 'Folder' && item.name !== 'Root'
    ) as any;
    const copiedNested = created.find(
      (item: any) => item.type === 'Folder' && item !== copiedRoot
    ) as any;
    const copiedParent = created.find((item: any) => item.name.startsWith('Parent')) as any;
    const copiedChild = created.find((item: any) => item.name.startsWith('Child')) as any;
    expect(copiedNested.folder).toBe(copiedRoot.folderId);
    expect(copiedParent.folder).toBe(copiedNested.folderId);
    expect(copiedChild.spatial.parentNodeId).toBe(copiedParent.name);
    expect(editor.selectedObject).toBe(copiedRoot);
  });
});

describe('EditorSelectionManager Compound Box3D', () => {
  const addBox = (scene: any, game: any, name: string, folder: string, x: number, y = 0) => {
    const box = new Box3DObject(game, name);
    Object.assign(box, {
      folder,
      x,
      y,
      z: 0,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      bottomWidth: 10,
      bottomDepth: 10,
      topWidth: 10,
      topDepth: 10,
      height: 10,
    });
    scene.entities.push(box);
    return box;
  };

  it('finds recursive Box3D members and derives the shared AABB centre', () => {
    const { scene, manager, game } = setup();
    const root = new Folder(game, 'Root');
    root.folderId = 'root';
    const nested = new Folder(game, 'Nested');
    nested.folderId = 'nested';
    nested.folder = root.folderId;
    scene.folders.push(root, nested);
    const left = addBox(scene, game, 'Left', root.folderId, -20);
    const right = addBox(scene, game, 'Right', nested.folderId, 30);
    const ignored = new Entity(game, 0, 0, 10, 10, 'Ignored');
    ignored.folder = nested.folderId;
    scene.entities.push(ignored);

    expect(manager.getCompoundBox3DObjects(root)).toEqual([left, right]);
    const state = manager.getCompoundBox3DState(root);
    expect(state?.x).toBe(5);
    expect(state?.y).toBe(0);
    expect(state?.z).toBe(0);
    expect(state?.pivotX).toEqual({ x: 5, y: 0, z: 0 });
    expect(state?.axisMode).toBe('camera');
  });

  it('scales member sizes and spacing without retroactively transforming new members', () => {
    const { scene, manager, game } = setup();
    const folder = new Folder(game, 'Group');
    folder.folderId = 'group';
    scene.folders.push(folder);
    const left = addBox(scene, game, 'Left', folder.folderId, -10);
    const right = addBox(scene, game, 'Right', folder.folderId, 10);

    expect(manager.applyCompoundBox3DField(folder, 'uniformScale', 2)).toBe(true);
    expect([left.x, right.x]).toEqual([-20, 20]);
    expect([left.uniformScale, right.uniformScale]).toEqual([2, 2]);

    const late = addBox(scene, game, 'Late', folder.folderId, 100);
    expect(late.uniformScale).toBe(1);
    expect(manager.applyCompoundBox3DField(folder, 'uniformScale', 3)).toBe(true);
    expect([left.x, right.x, late.x]).toEqual([-30, 30, 150]);
    expect([left.uniformScale, right.uniformScale, late.uniformScale]).toEqual([3, 3, 1.5]);
  });

  it('applies frustum ratios and additive top offsets over sequential edits', () => {
    const { scene, manager, game } = setup();
    const folder = new Folder(game, 'Group');
    folder.folderId = 'group';
    scene.folders.push(folder);
    const box = addBox(scene, game, 'Box', folder.folderId, 0);

    manager.applyCompoundBox3DField(folder, 'topWidth', 2);
    manager.applyCompoundBox3DField(folder, 'topWidth', 3);
    manager.applyCompoundBox3DField(folder, 'topOffsetX', 4);
    manager.applyCompoundBox3DField(folder, 'topOffsetX', 7);

    expect(box.topWidth).toBe(30);
    expect(box.topOffsetX).toBe(7);
  });

  it('rigidly rotates every member and persists the controller state on Folder', () => {
    const { scene, manager, game } = setup();
    const folder = new Folder(game, 'Group');
    folder.folderId = 'group';
    scene.folders.push(folder);
    const box = addBox(scene, game, 'Box', folder.folderId, 20);
    box.rotationX = 13;
    box.rotationY = -22;
    box.pivotX = { x: 2, y: 3, z: 4 };
    const before = box.getWorldVertices();
    const state = manager.getCompoundBox3DState(folder)!;

    manager.applyCompoundBox3DField(folder, 'rotationZ', 90);

    const expected = before.map((point) =>
      rotateAroundAxis(point, state.pivotZ, { x: 0, y: 0, z: 1 }, 90)
    );
    box.getWorldVertices().forEach((point, index) => {
      expect(point.x).toBeCloseTo(expected[index].x, 6);
      expect(point.y).toBeCloseTo(expected[index].y, 6);
      expect(point.z).toBeCloseTo(expected[index].z, 6);
    });
    const restored = Folder.fromData(game, folder.toJSON());
    expect(restored.compoundBox3D?.rotationZ).toBe(90);
    expect(restored.compoundBox3D?.pivotZ).toEqual(state.pivotZ);
  });

  it('stores independent Compound axis mode and tilt without transforming members', () => {
    const { scene, manager, game } = setup();
    const folder = new Folder(game, 'Group');
    folder.folderId = 'group';
    scene.folders.push(folder);
    const box = addBox(scene, game, 'Box', folder.folderId, 20);
    const before = box.getWorldVertices();

    expect(manager.applyCompoundBox3DAxisSetting(folder, 'axisMode', 'object')).toBe(true);
    expect(manager.applyCompoundBox3DAxisSetting(folder, 'axisRotationZ', 90)).toBe(true);
    expect(folder.compoundBox3D?.axisMode).toBe('object');
    expect(folder.compoundBox3D?.axisRotationZ).toBe(90);
    expect(box.getWorldVertices()).toEqual(before);
  });
});
