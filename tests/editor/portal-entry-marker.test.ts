import { describe, expect, it, vi } from 'vitest';
import { SceneObject } from '../../src/entities/SceneObject';
import { SceneEditor } from '../../src/tools/SceneEditor';
import { QuadObject } from '../../src/entities/QuadObject';
import { Actor } from '../../src/entities/Actor';
import { ThreeDParallaxSystem } from '../../src/systems/ThreeDParallaxSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('Portal entry marker', () => {
  it('moves with its own Entry Parallax when the camera pans', () => {
    const selected = new SceneObject('portal', 'test') as SceneObject & { x: number; y: number };
    selected.x = 100;
    selected.y = 150;
    selected.parallax = 1;
    selected.components = [
      {
        type: 'Portal',
        targetSceneId: '',
        targetPortalId: '',
        entryOffsetX: 10,
        entryOffsetY: -20,
        entryParallax: 0.4,
      },
    ];
    const camera = { x: 20, y: 30, zoom: 2 };
    const editor = {
      enabled: true,
      portalEntryAnchors: new WeakMap(),
      selectedObject: selected,
      game: {
        sceneManager: { currentScene: { camera, scaling: { enabled: false } } },
        bufferCanvas: { width: 800, height: 600 },
      },
      selectionManager: { hasMultiSelection: () => false },
      transformManager: { currentPolygon: [], isBoxSelecting: () => false },
    };
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
    };
    SceneEditor.prototype.render.call(editor as any, ctx as any);
    expect(ctx.translate).toHaveBeenLastCalledWith(
      400 + 2 * (110 - 20 * 0.4),
      300 + 2 * (130 - 30 * 0.4)
    );
    ctx.translate.mockClear();
    camera.x += 50;
    camera.y -= 25;
    SceneEditor.prototype.render.call(editor as any, ctx as any);
    expect(ctx.translate).toHaveBeenLastCalledWith(
      400 + 2 * (110 - 70 * 0.4),
      300 + 2 * (130 - 5 * 0.4)
    );
    const portal = selected.components[0];
    if (portal.type !== 'Portal') throw new Error('Expected Portal');
    portal.entryParallax = 0.8;
    ctx.translate.mockClear();
    SceneEditor.prototype.render.call(editor as any, ctx as any);
    expect(ctx.translate).toHaveBeenLastCalledWith(
      400 + 2 * (110 - 70 * 0.8),
      300 + 2 * (130 - 5 * 0.8)
    );
  });
  it('stays with an Actor on the same perspective floor as the camera moves', () => {
    const fixture = createSceneFixture();
    const scene = fixture.scene;
    scene.camera.x = 0;
    scene.camera.y = 0;
    scene.camera.zoom = 1;
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: -40, y: 40, p: 0.5 },
      { x: 40, y: 40, p: 0.5 },
      { x: 240, y: 400, p: 1 },
      { x: -240, y: 400, p: 1 },
    ];
    floor.components = [{ type: 'WalkBox', mode: 'Add' }, { type: '3d-parallax' }];
    scene.addEntity(floor);
    const point = floor.getGridPointAt(0.5, 0.35, true);
    const p = floor.getParallaxAtGrid(0.5, 0.35);
    const actor = new Actor(fixture.game, point.x, point.y, 10, 10, 'hero');
    actor.parallax = p;
    actor.spatial = { parentNodeId: floor.name, relation: 'on' };
    scene.addEntity(actor);
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });
    const portal = new QuadObject(fixture.game, 'portal');
    portal.x = actor.x;
    portal.y = actor.y;
    portal.spatial = { parentNodeId: floor.name, relation: 'on' };
    portal.components = [
      { type: 'Portal', targetSceneId: '', targetPortalId: '', entryParallax: actor.parallax },
    ];
    scene.addEntity(portal);
    const editor = Object.create(SceneEditor.prototype) as SceneEditor;
    (editor as any).portalEntryAnchors = new WeakMap();
    editor.game = fixture.game;
    editor.enabled = true;
    editor.selectionManager = { selectedObject: portal, hasMultiSelection: () => false } as any;
    editor.transformManager = {
      currentPolygon: [],
      isBoxSelecting: () => false,
      isDragging: false,
    } as any;
    (fixture.game as any).bufferCanvas = { width: 800, height: 600 };
    const translate = vi.fn();
    const ctx = new Proxy({ translate, canvas: { width: 800, height: 600 } } as any, {
      get: (target, key) => (key in target ? target[key] : () => {}),
      set: (target, key, value) => {
        target[key] = value;
        return true;
      },
    });
    editor.render(ctx);
    const before = translate.mock.calls[0];
    const actorBefore = {
      x: actor.x - scene.camera.x * actor.parallax,
      y: actor.y - scene.camera.y * actor.parallax,
    };
    translate.mockClear();
    scene.camera.x += 100;
    scene.camera.y += 60;
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });
    editor.render(ctx);
    const after = translate.mock.calls[0];
    const actorAfter = {
      x: actor.x - scene.camera.x * actor.parallax,
      y: actor.y - scene.camera.y * actor.parallax,
    };
    expect(after[0] - before[0]).toBeCloseTo(actorAfter.x - actorBefore.x, 3);
    expect(after[1] - before[1]).toBeCloseTo(actorAfter.y - actorBefore.y, 3);
  });
});
