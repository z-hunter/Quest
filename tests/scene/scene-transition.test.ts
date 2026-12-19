import { describe, it, expect, vi } from 'vitest';
import { createSceneFixture } from '../fixtures/sceneFactory';
import { Actor } from '../../src/entities/Actor';
import { QuadObject } from '../../src/entities/QuadObject';
import { SceneManager } from '../../src/scene/SceneManager';
import { toVisualPosition } from '../../src/utils/Parallax';

describe('Scene Transitions (Exit/Entry)', () => {
  it('places a Quad Entry on the floor beneath its vertices and keeps that anchor as the camera moves', () => {
    const fixture = createSceneFixture();
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    const source = fixture.scene;
    const destination = fixture.addScene('destination', 'Destination');
    manager.scenes.set(destination.id, destination);
    manager.currentScene = source;
    destination.camera.x = -150;

    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: 30, y: 0, p: 0.5 },
      { x: 70, y: 0, p: 0.5 },
      { x: 150, y: 180, p: 1 },
      { x: -50, y: 180, p: 1 },
    ];
    floor.components = [
      { type: 'WalkBox', mode: 'Add' },
      { type: '3d-parallax' },
      { type: 'Depth scaling controller', min: 0.15, max: 1 },
    ];
    destination.addEntity(floor);

    const entry = new QuadObject(fixture.game, 'E1');
    entry.x = 50;
    entry.y = 120;
    entry.parallax = 1;
    entry.vertices = [
      { x: 45, y: 10, p: 0.51 },
      { x: 55, y: 10, p: 0.51 },
      { x: 55, y: 20, p: 0.55 },
      { x: 45, y: 20, p: 0.55 },
    ];
    entry.components = [{ type: 'Entry', direction: 'right' }];
    destination.addEntity(entry);

    const actor = new Actor(fixture.game, -100, 100);
    actor.colliderWidth = 70;
    actor.colliderHeight = 4;
    source.addEntity(actor);

    manager.transferActorToScene(actor, destination.id, { targetEntryId: entry.name });

    const center = entry.getGridPointAt(0.5, 0.5);
    const anchor = floor.getSurfaceMetricsAt(center.x, center.y)!;
    expect(actor.scene).toBe(destination);
    expect(actor.spatial).toEqual({ parentNodeId: floor.name, relation: 'on' });
    expect(actor.parallax).toBeCloseTo(anchor.parallax);
    expect(actor.direction).toBe('right');
    expect(destination.isWalkable(actor.x, actor.y, actor)).toBe(true);

    destination.camera.x -= 100;
    destination.update(16);
    const projected = toVisualPosition(actor, destination.camera, actor.parallax);
    const expected = floor.getGridPointAt(anchor.u, anchor.v, true);
    expect(projected.x).toBeCloseTo(expected.x);
    expect(projected.y).toBeCloseTo(expected.y);
    expect(destination.isWalkable(actor.x, actor.y, actor)).toBe(true);
  });

  it('transitions an actor to another scene and places it at the Entry point', async () => {
    const fixture = createSceneFixture();
    const sceneA = fixture.scene;
    const game = fixture.game;
    const sceneManager = game.sceneManager;

    // 1. Setup Scene B (destination)
    const sceneB = fixture.addScene('scene-b', 'Scene B');

    // Switch manager's focus to Scene B temporarily to add trigger there
    sceneManager.currentScene = sceneB;
    const entryObj = fixture.addTriggerbox('entry-1', {
      components: [{ type: 'Entry', direction: 'right' }],
    });
    entryObj.poly = [
      { x: 100, y: 100 },
      { x: 120, y: 100 },
      { x: 120, y: 120 },
      { x: 100, y: 120 },
    ];

    // 2. Setup Scene A with Exit
    sceneManager.currentScene = sceneA;
    const exitObj = fixture.addTriggerbox('exit-1', {
      components: [{ type: 'Exit', targetSceneId: 'scene-b', targetEntryId: 'entry-1' }],
    });
    exitObj.poly = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ];

    // 3. Add Actor to Scene A (as player so exit triggers scene switch)
    const actor = new Actor(game, 50, 50);
    (actor as any).game = game;
    actor.name = 'hero';
    actor.isPlayer = true;
    sceneA.entities.push(actor);
    sceneA.player = actor;

    // 4. Move Actor into Exit trigger
    actor.x = 10;
    actor.y = 10;

    // 5. Run update loop to trigger collision
    sceneA.update(16);

    // Assertions
    expect(sceneManager.currentScene?.id).toBe('scene-b');

    // Check placement at Entry center (110, 110)
    expect(actor.x).toBe(110);
    expect(actor.y).toBe(110);

    expect(actor.direction).toBe('right');
  });

  it('transitions through reciprocal Portals using destination offsets and overrides', () => {
    const fixture = createSceneFixture();
    const source = fixture.scene;
    const destination = fixture.addScene('portal-destination');
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    manager.currentScene = source;
    manager.scenes.set(source.id, source);
    manager.scenes.set(destination.id, destination);
    const portalA = fixture.addTriggerbox('PortalA', {
      scene: source,
      components: [
        {
          type: 'Portal',
          targetSceneId: destination.id,
          targetPortalId: 'PortalB',
        },
      ],
    });
    const portalB = fixture.addTriggerbox('PortalB', {
      scene: destination,
      components: [
        {
          type: 'Portal',
          targetSceneId: source.id,
          targetPortalId: 'PortalA',
          entryOffsetX: 7,
          entryOffsetY: -3,
          entryParallax: 0.4,
          entryLayer: 5,
          entryDirection: 'left',
        },
      ],
    });
    portalB.poly = [
      { x: 100, y: 200 },
      { x: 120, y: 200 },
      { x: 120, y: 220 },
      { x: 100, y: 220 },
    ];
    const actor = fixture.addPlayer('PortalHero', 10, 10);
    source.player = actor;

    source.activateObject(portalA, 0, actor);

    expect(actor.scene).toBe(destination);
    expect(actor.x).toBe(117);
    expect(actor.y).toBe(207);
    expect(actor.parallax).toBe(0.4);
    expect(actor.layer).toBe(5);
    expect(actor.direction).toBe('left');
    expect(manager.currentScene).toBe(destination);
  });

  it('waits in the background for an unloaded target Portal before transferring the Actor', async () => {
    const fixture = createSceneFixture();
    const source = fixture.scene;
    const destination = fixture.addScene('deferred-target');
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    manager.currentScene = source;
    manager.scenes.set(source.id, source);
    const portalA = fixture.addTriggerbox('A', {
      scene: source,
      components: [{ type: 'Portal', targetSceneId: destination.id, targetPortalId: 'B' }],
    });
    fixture.addTriggerbox('B', {
      scene: destination,
      components: [{ type: 'Portal', targetSceneId: source.id, targetPortalId: 'A' }],
    });
    const actor = fixture.addPlayer('hero', 10, 10);
    source.player = actor;
    let finish!: (scene: typeof destination) => void;
    const load = vi.spyOn(manager, 'loadPortalScene').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    vi.spyOn(manager, 'releasePortalScene').mockImplementation(() => {});
    source.activateObject(portalA, 0, actor);
    source.activateObject(portalA, 0, actor);
    expect(actor.scene).toBe(source);
    expect(load).toHaveBeenCalledOnce();
    manager.scenes.set(destination.id, destination);
    finish(destination);
    await Promise.resolve();
    expect(actor.scene).toBe(destination);
  });

  it('places a Portal arrival on its 3d floor with matching depth and scale', () => {
    const fixture = createSceneFixture();
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    const source = fixture.scene;
    manager.currentScene = source;
    manager.scenes.set(source.id, source);
    const destination = fixture.addScene('portal-depth');
    manager.scenes.set(destination.id, destination);
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: -100, y: -100, p: 0.5 },
      { x: 200, y: -100, p: 0.5 },
      { x: 200, y: 200, p: 1 },
      { x: -100, y: 200, p: 1 },
    ];
    floor.components = [
      { type: 'WalkBox', mode: 'Add' },
      { type: '3d-parallax' },
      { type: 'Depth scaling controller', min: 0.1, max: 1 },
    ];
    destination.addEntity(floor);
    const entry = new QuadObject(fixture.game, 'portal-b');
    entry.x = 40;
    entry.y = 40;
    entry.spatial = { parentNodeId: floor.name, relation: 'on' };
    entry.components = [
      {
        type: 'Portal',
        targetSceneId: source.id,
        targetPortalId: 'portal-a',
        entryOffsetX: 5,
        entryOffsetY: 5,
        entryParallax: 0.65,
      },
    ];
    destination.addEntity(entry);
    const actor = new Actor(fixture.game, 0, 0, 10, 10, 'hero');
    source.addEntity(actor);
    manager.transferActorToScene(actor, destination.id, {
      targetEntryId: entry.name,
      activateScene: false,
    });
    expect(actor.spatial.parentNodeId).toBe('floor');
    expect(actor.parallax).toBeCloseTo(0.65, 4);
    const binding = (actor as any).__surfaceParallaxBinding;
    expect(binding).toBeDefined();
    expect(actor.scale).toBeCloseTo(actor.modelScale * destination.getDepthScaleFor(actor));
    const oldP = actor.parallax;
    destination.update(16);
    actor.x += 1;
    destination.update(16);
    expect(Math.abs(actor.parallax - oldP)).toBeLessThan(0.05);
    expect(actor.scale).toBeCloseTo(actor.modelScale * destination.getDepthScaleFor(actor));
  });

  it('does not transition through a self-linked Portal', () => {
    const fixture = createSceneFixture();
    const scene = fixture.scene;
    const portal = fixture.addTriggerbox('SelfPortal', {
      components: [
        {
          type: 'Portal',
          targetSceneId: scene.id,
          targetPortalId: 'SelfPortal',
        },
      ],
    });
    const actor = fixture.addPlayer('Hero', 1, 1);

    scene.activateObject(portal, 0, actor);

    expect(actor.scene).toBe(scene);
    expect(actor.x).toBe(1);
    expect(actor.y).toBe(1);
  });

  it('supports same-scene transition when targetSceneId is empty', () => {
    const fixture = createSceneFixture();
    const scene = fixture.scene;
    const game = fixture.game;
    const sceneManager = game.sceneManager;

    const player = fixture.addPlayer('player', 50, 50);
    (player as any).game = game;

    const entryObj = fixture.addTriggerbox('entry-1', {
      components: [{ type: 'Entry' }],
    });
    entryObj.poly = [
      { x: 200, y: 200 },
      { x: 210, y: 200 },
      { x: 210, y: 210 },
      { x: 200, y: 210 },
    ];

    const emitActorAction = vi.fn();
    (game as any).emitActorAction = emitActorAction;
    const exitObj = fixture.addTriggerbox('exit-1', {
      components: [
        { type: 'Exit', targetSceneId: '', targetEntryId: 'entry-1', navigationOnly: true },
      ],
    });
    exitObj.poly = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];

    player.x = 5;
    player.y = 5;
    scene.update(16);

    expect(sceneManager.currentScene?.id).toBe(scene.id);
    expect(player.x).toBe(205);
    expect(player.y).toBe(205);
    expect(emitActorAction).toHaveBeenCalledWith(player, 'left_immediate_area');
  });

  it('replans an active route after a same-scene Exit places an actor at its Entry', () => {
    const fixture = createSceneFixture();
    const scene = fixture.scene;
    const sceneManager = fixture.game.sceneManager;
    const player = fixture.addPlayer('player', 5, 5);

    const entryObj = fixture.addTriggerbox('entry-1', {
      components: [{ type: 'Entry' }],
    });
    entryObj.poly = [
      { x: 200, y: 200 },
      { x: 210, y: 200 },
      { x: 210, y: 210 },
      { x: 200, y: 210 },
    ];

    const exitObj = fixture.addTriggerbox('exit-1', {
      components: [{ type: 'Exit', targetSceneId: scene.id, targetEntryId: 'entry-1' }],
    });
    exitObj.poly = [
      { x: 40, y: 0 },
      { x: 60, y: 0 },
      { x: 60, y: 20 },
      { x: 40, y: 20 },
    ];

    // This represents a worker route produced before the actor touched the Exit.
    player.startPlannedRoute({ x: 300, y: 205 }, [
      { x: 50, y: 5 },
      { x: 300, y: 205 },
    ]);

    expect(sceneManager.currentScene).toBe(scene);
    expect((player as any).plannedMoveTarget).toEqual({ x: 300, y: 205 });
    sceneManager.transferActorToScene(player, scene.id, { targetEntryId: 'entry-1' });

    expect(player.state).toBe('walk');
    expect(player.getMoveResult()).toMatchObject({ status: 'started', target: { x: 300, y: 205 } });
    expect(player.target).toEqual({ x: 300, y: 205 });
    expect(player.route).toEqual([{ x: 300, y: 205 }]);
  });

  it('works with Exit component on an Entity', () => {
    const fixture = createSceneFixture();
    const sceneA = fixture.scene;
    const game = fixture.game;
    const sceneManager = game.sceneManager;

    const sceneB = fixture.addScene('scene-b', 'Scene B');
    sceneManager.currentScene = sceneB;
    const entryObj = fixture.addTriggerbox('entry-1', {
      components: [{ type: 'Entry' }],
    });
    entryObj.poly = [
      { x: 100, y: 100 },
      { x: 110, y: 100 },
      { x: 110, y: 110 },
      { x: 100, y: 110 },
    ];

    sceneManager.currentScene = sceneA;
    const door = fixture.addEntity('door', {
      components: [{ type: 'Exit', targetSceneId: 'scene-b', targetEntryId: 'entry-1' }],
    });
    door.x = 10;
    door.y = 10;
    door.baseWidth = 20;
    door.baseHeight = 20;

    const actor = new Actor(game, 50, 50);
    (actor as any).game = game;
    actor.isPlayer = true;
    sceneA.entities.push(actor);
    sceneA.player = actor;

    // Collision
    actor.x = 10;
    actor.y = 10;
    sceneA.update(16);

    expect(sceneManager.currentScene?.id).toBe('scene-b');
    expect(actor.x).toBe(105);
    expect(actor.y).toBe(105);

    // VERIFY: The door entity should NOT have moved to sceneB
    expect(sceneB.entities).not.toContain(door);
    expect(sceneA.entities).toContain(door);
  });

  it('checks an Exit Quad against the actor visual collider under parallax', () => {
    const fixture = createSceneFixture();
    const sceneA = fixture.scene;
    const game = fixture.game;
    const sceneManager = game.sceneManager;

    sceneA.camera.x = 100;
    sceneA.camera.y = 0;

    const sceneB = fixture.addScene('scene-b', 'Scene B');
    sceneManager.currentScene = sceneB;
    const entryObj = fixture.addTriggerbox('entry-1', {
      components: [{ type: 'Entry' }],
    });
    entryObj.poly = [
      { x: 100, y: 100 },
      { x: 110, y: 100 },
      { x: 110, y: 110 },
      { x: 100, y: 110 },
    ];

    sceneManager.currentScene = sceneA;
    const exitQuad = new QuadObject(game, 'exit-quad');
    exitQuad.vertices = [
      { x: 0, y: 0, p: 1.5 },
      { x: 20, y: 0, p: 1.5 },
      { x: 20, y: 20, p: 1.5 },
      { x: 0, y: 20, p: 1.5 },
    ];
    exitQuad.components = [{ type: 'Exit', targetSceneId: 'scene-b', targetEntryId: 'entry-1' }];
    sceneA.addEntity(exitQuad);

    const actor = new Actor(game, -40, 10);
    actor.name = 'hero';
    actor.isPlayer = true;
    actor.parallax = 1.5;
    actor.colliderWidth = 4;
    actor.colliderHeight = 4;
    sceneA.addEntity(actor);
    sceneA.player = actor;

    sceneA.update(16);
    expect(sceneManager.currentScene?.id).toBe(sceneA.id);

    actor.x = 10;
    actor.y = 10;
    sceneA.update(16);

    expect(sceneManager.currentScene?.id).toBe('scene-b');
    expect(actor.x).toBe(105);
    expect(actor.y).toBe(105);
  });

  it('keeps Entry placement walkable after destination depth scaling changes the collider', () => {
    const fixture = createSceneFixture();
    const game = fixture.game;
    const scene = fixture.scene;
    const manager = new SceneManager(game);
    game.sceneManager = manager;
    manager.currentScene = scene;
    manager.scenes.set(scene.id, scene);

    const floor = new QuadObject(game, 'floor');
    floor.vertices = [
      { x: -158.78036469627548, y: -9.782594419843486, p: 0.6 },
      { x: 203.21963530372452, y: -10.782594419843486, p: 0.6 },
      { x: 450, y: 112, p: 1 },
      { x: -309, y: 112, p: 1 },
    ];
    floor.components = [
      { type: 'WalkBox', mode: 'Invert' },
      { type: 'Depth scaling controller', min: 0.5, max: 1 },
      { type: '3d-parallax' },
    ];
    scene.addEntity(floor);

    const entry = fixture.addTriggerbox('ex', {
      components: [{ type: 'Entry', direction: 'down' }],
    });
    entry.poly = [
      { x: 280.6394173477212, y: -6.72046583123894 },
      { x: 335, y: 41 },
      { x: 191.63941734772118, y: 37.27953416876106 },
    ];

    const sourceX = -229.17067976099196;
    const sourceY = -100.80698746858366;
    const targetX = 269.0929448984808;
    const targetY = 23.85302277917404;
    const actor = new Actor(game, targetX, targetY, 10, 10, 'Hero');
    actor.isPlayer = true;
    actor.modelScale = 0.84;
    actor.colliderWidth = 88;
    actor.colliderHeight = 4;
    actor.parallax = 1;
    actor.spatial = { parentNodeId: floor.name, relation: 'on' };
    scene.addEntity(actor);
    scene.player = actor;
    actor.update(0);
    scene.update(16);
    actor.x = sourceX;
    actor.y = sourceY;
    actor.update(0);
    expect((actor as any).__surfaceParallaxBinding).toBeDefined();

    manager.transferActorToScene(actor, scene.id, {
      targetEntryId: entry.name,
      activateScene: false,
    });

    expect(scene.isWalkable(actor.x, actor.y, actor)).toBe(true);
    scene.update(16);
    expect(scene.isWalkable(actor.x, actor.y, actor)).toBe(true);
  });
});
