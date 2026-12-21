import { afterEach, describe, expect, it, vi } from 'vitest';
import { Entity } from '../../src/entities/Entity';
import type { ParserCommandSpec } from '../../src/mechanics/parserTypes';
import { QuadObject } from '../../src/entities/QuadObject';
import {
  GAME_DESIGN_HEIGHT,
  GAME_DESIGN_WIDTH,
  setGameDesignResolution,
} from '../../src/core/Resolution';
import { handleSceneClick } from '../../src/scene/SceneInteraction';
import { ComponentSystem } from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

afterEach(() => setGameDesignResolution(GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT));

describe('Scene interaction text layer', () => {
  it('walks to a distant portal on the floor surface before activating it', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: -40, y: -40, p: 0.8 },
      { x: 200, y: -40, p: 0.8 },
      { x: 200, y: 40, p: 0.8 },
      { x: -40, y: 40, p: 0.8 },
    ];
    floor.components = [{ type: 'WalkBox', mode: 'Add' }, { type: '3d-parallax' }];
    fixture.scene.addEntity(floor);
    const door = new QuadObject(fixture.game, 'door');
    door.vertices = [
      { x: 170, y: -20, p: 0.8 },
      { x: 190, y: -20, p: 0.8 },
      { x: 190, y: 20, p: 0.8 },
      { x: 170, y: 20, p: 0.8 },
    ];
    door.components = [
      { type: 'Exit', portal: true, targetSceneId: 'other', targetEntryId: 'entry' },
    ];
    fixture.scene.addEntity(door);
    const player = fixture.addPlayer('Hero', 0, 0);
    player.parallax = 0.8;
    player.spatial = { parentNodeId: floor.name, relation: 'on' };

    vi.useFakeTimers();
    const activate = vi.spyOn(ComponentSystem, 'handleActivation').mockReturnValue(true);
    const walk = vi.spyOn(player, 'moveToVisual');
    try {
      handleSceneClick(fixture.scene, GAME_DESIGN_WIDTH / 2 + 180, GAME_DESIGN_HEIGHT / 2);
      expect(walk).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), floor);
      expect(player.getMoveResult().status).toBe('started');
      expect(activate).not.toHaveBeenCalled();

      player.update(10000, () => true);
      expect(player.getMoveResult().status).toBe('arrived');
      vi.advanceTimersByTime(50);
      expect(activate).toHaveBeenCalledExactlyOnceWith(door, fixture.scene, 0, player);
    } finally {
      activate.mockRestore();
      walk.mockRestore();
      vi.useRealTimers();
    }
  });

  it('shows the triggerbox title on click when it has TA', () => {
    const fixture = createSceneFixture();
    fixture.addTriggerbox('tb_drawer', {
      title: 'Desk Drawer',
      description: 'A shallow desk drawer.',
    });

    handleSceneClick(fixture.scene, GAME_DESIGN_WIDTH / 2 + 5, GAME_DESIGN_HEIGHT / 2 + 5);

    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Desk Drawer' })
    );
  });

  it('lets pointer input pass through a zero-opacity Static to a portal Exit', () => {
    const fixture = createSceneFixture();
    const exit = fixture.addEntity('portal_exit', {
      components: [{ type: 'Exit', portal: true, targetSceneId: 'other' }],
    });
    exit.layer = 1;

    const overlay = fixture.addEntity('transparent_static');
    overlay.layer = 2;
    overlay.opacity = 0;

    const x = GAME_DESIGN_WIDTH / 2;
    const y = GAME_DESIGN_HEIGHT / 2 - 5;
    const activate = vi.spyOn(ComponentSystem, 'handleActivation').mockReturnValue(true);
    try {
      expect(overlay.hitTest(0, -5)).toBe(false);
      expect(overlay.containsPoint(0, -5)).toBe(true);
      expect(fixture.scene.checkHover(x, y)).toBe('back');

      handleSceneClick(fixture.scene, x, y);

      expect(activate).toHaveBeenCalledWith(exit, fixture.scene, 0, undefined);
    } finally {
      activate.mockRestore();
    }
  });

  it('lets an unfilled portal Quad receive hover and click input', () => {
    const fixture = createSceneFixture();
    const door = new QuadObject(fixture.game, 'door');
    door.vertices = [
      { x: -20, y: -25, p: 1 },
      { x: 20, y: -25, p: 1 },
      { x: 20, y: 5, p: 1 },
      { x: -20, y: 5, p: 1 },
    ];
    door.filled = false;
    door.spriteName = null;
    door.components = [{ type: 'Exit', portal: true, targetSceneId: 'other' }];
    fixture.scene.addEntity(door);

    const x = GAME_DESIGN_WIDTH / 2;
    const y = GAME_DESIGN_HEIGHT / 2 - 5;
    const activate = vi.spyOn(ComponentSystem, 'handleActivation').mockReturnValue(true);
    try {
      expect(fixture.scene.checkHover(x, y)).toBe('back');
      handleSceneClick(fixture.scene, x, y);
      expect(activate).toHaveBeenCalledWith(door, fixture.scene, 0, undefined);
    } finally {
      activate.mockRestore();
    }
  });

  it('lets pointer input pass through a zero-opacity portal Quad to an underlying portal', () => {
    const fixture = createSceneFixture();
    const door = new QuadObject(fixture.game, 'door');
    door.vertices = [
      { x: -20, y: -25, p: 1 },
      { x: 20, y: -25, p: 1 },
      { x: 20, y: 5, p: 1 },
      { x: -20, y: 5, p: 1 },
    ];
    door.layer = 1;
    door.components = [{ type: 'Exit', portal: true, targetSceneId: 'other' }];
    fixture.scene.addEntity(door);

    const overlay = new QuadObject(fixture.game, 'transparent_portal');
    overlay.vertices = door.vertices.map((vertex) => ({ ...vertex }));
    overlay.opacity = 0;
    overlay.layer = 2;
    overlay.components = [{ type: 'Exit', portal: true, targetSceneId: 'blocked' }];
    fixture.scene.addEntity(overlay);

    const x = GAME_DESIGN_WIDTH / 2;
    const y = GAME_DESIGN_HEIGHT / 2 - 5;
    const activate = vi.spyOn(ComponentSystem, 'handleActivation').mockReturnValue(true);
    try {
      expect(fixture.scene.checkHover(x, y)).toBe('back');
      handleSceneClick(fixture.scene, x, y);
      expect(activate).toHaveBeenCalledExactlyOnceWith(door, fixture.scene, 0, undefined);
    } finally {
      activate.mockRestore();
    }
  });

  it('lets pointer input through an empty unfilled Quad when its opacity reaches zero', () => {
    const fixture = createSceneFixture();
    const door = new QuadObject(fixture.game, 'portal_exit');
    door.vertices = [
      { x: -20, y: -25, p: 1 },
      { x: 20, y: -25, p: 1 },
      { x: 20, y: 5, p: 1 },
      { x: -20, y: 5, p: 1 },
    ];
    door.components = [{ type: 'Exit', portal: true, targetSceneId: 'other' }];
    door.layer = 1;
    fixture.scene.addEntity(door);

    const overlay = new QuadObject(fixture.game, 'empty_overlay');
    overlay.vertices = door.vertices.map((vertex) => ({ ...vertex }));
    overlay.filled = false;
    overlay.spriteName = null;
    overlay.layer = 2;
    fixture.scene.addEntity(overlay);

    const x = GAME_DESIGN_WIDTH / 2;
    const y = GAME_DESIGN_HEIGHT / 2 - 5;
    const activate = vi.spyOn(ComponentSystem, 'handleActivation').mockReturnValue(true);
    try {
      expect(overlay.hitTest(0, -5)).toBe(true);
      expect(fixture.scene.checkHover(x, y)).toBeNull();
      handleSceneClick(fixture.scene, x, y);
      expect(activate).not.toHaveBeenCalled();

      overlay.opacity = 0;
      expect(overlay.hitTest(0, -5)).toBe(false);
      expect(fixture.scene.checkHover(x, y)).toBe('back');
      handleSceneClick(fixture.scene, x, y);
      expect(activate).toHaveBeenCalledWith(door, fixture.scene, 0, undefined);
    } finally {
      activate.mockRestore();
    }
  });

  it('runs and displays a look override on click before normal activation or movement', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 0, 0);
    fixture.addTriggerbox('target', { title: 'Target', description: 'Default text.' });
    fixture.textAssets.setParserCommands([
      {
        id: 'custom_target_look',
        phrases: [],
        arguments: [],
        override: { action: 'look', targetId: 'target' },
        plan: [{ type: 'showText', text: 'Authored look text.' }],
      },
    ]);
    const moveTo = vi.spyOn(player, 'moveTo');

    handleSceneClick(fixture.scene, GAME_DESIGN_WIDTH / 2 + 5, GAME_DESIGN_HEIGHT / 2 + 5);

    expect(fixture.messages.at(-1)).toBe('Authored look text.');
    expect(moveTo).not.toHaveBeenCalled();
  });

  it('uses the active source resolution for screen-to-world click mapping', () => {
    const fixture = createSceneFixture();
    setGameDesignResolution(640, 360);
    fixture.addTriggerbox('tb_center', {
      title: 'Center Trigger',
      description: 'Centered hotspot.',
    });

    handleSceneClick(fixture.scene, 320, 180);

    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Center Trigger' })
    );
  });

  it('keeps editor-locked top-layer entities interactive at runtime', () => {
    const fixture = createSceneFixture();
    const back = fixture.addTriggerbox('tb_back', {
      title: 'Back Trigger',
      description: 'Behind the ghost.',
    });
    back.layer = 1;

    const ghost = fixture.addEntity('ghost_item', {
      title: 'Ghost Item',
      description: 'Should not intercept clicks.',
    });
    ghost.layer = 2;
    ghost.x = 5;
    ghost.y = 10;
    ghost.locked = true;

    handleSceneClick(fixture.scene, 215, 155);

    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Ghost Item' })
    );
  });

  it('does not show a hand cursor for State-only script events on entities', () => {
    const fixture = createSceneFixture();
    const tv = fixture.addEntity('tv', {
      title: 'TV',
      description: 'A television.',
      components: [{ type: 'State', id: 'power', valueType: 'string', initialValue: 'off' }],
    });
    tv.interactions = { 'state:power': 'tv_power_changed' };

    expect(fixture.scene.checkHover(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2)).toBeNull();
  });

  it('still shows a hand cursor for click-facing script events on entities', () => {
    const fixture = createSceneFixture();
    const button = fixture.addEntity('button', {
      title: 'Button',
      description: 'A clickable button.',
    });
    button.interactions = { use: 'button_use' };

    expect(fixture.scene.checkHover(GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2)).toBe('hand');
  });

  it('hits parallax entities at their rendered screen position', () => {
    const fixture = createSceneFixture();
    setGameDesignResolution(800, 600);
    fixture.scene.camera.x = 200;
    fixture.scene.camera.y = 100;

    const entity = fixture.addEntity('near_item', {
      title: 'Near Item',
      description: 'A parallax item.',
    });
    entity.x = 300;
    entity.y = 180;
    entity.width = 40;
    entity.height = 60;
    entity.parallax = 1.6;

    handleSceneClick(
      fixture.scene,
      entity.x - fixture.scene.camera.x * entity.parallax + 400,
      entity.y - fixture.scene.camera.y * entity.parallax + 300
    );

    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Near Item' })
    );
  });

  it('ignores interaction-locked top-layer entities so clicks pass through to objects below', () => {
    const fixture = createSceneFixture();
    const back = fixture.addTriggerbox('tb_back', {
      title: 'Back Trigger',
      description: 'Behind the ghost.',
    });
    back.layer = 1;

    const ghost = fixture.addEntity('ghost_item', {
      title: 'Ghost Item',
      description: 'Should not intercept clicks.',
    });
    ghost.layer = 2;
    ghost.x = 5;
    ghost.y = 10;
    ghost.interactionLocked = true;

    handleSceneClick(fixture.scene, 215, 155);

    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Back Trigger' })
    );
  });

  it('ignores untitled technical subscene surfaces so clicks pass through to objects below', () => {
    const fixture = createSceneFixture();
    fixture.scene.activeSubscene = 'DrawerZone';

    const drawerBody = fixture.addTriggerbox('drawer_body', {
      title: 'Middle drawer',
      description: 'The drawer body.',
      components: [{ type: 'Switch', state: 2 }],
    });
    drawerBody.layer = 1;
    fixture.scene.subsceneEntities.add(drawerBody);

    const surface = fixture.addTriggerbox('drawer_surface', {
      title: null,
      description: 'Technical storage surface.',
      components: [{ type: 'Surface', relation: 'in', capacity: 2, items: [] }],
    });
    surface.layer = 4;
    fixture.scene.subsceneEntities.add(surface);

    handleSceneClick(fixture.scene, 215, 155);

    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Middle drawer' })
    );
  });

  it('click reveals a lookable hidden title but not an examinable one', () => {
    const fixture = createSceneFixture();
    const lookable = fixture.addTriggerbox('lookable_trigger', {
      title: 'Lookable Trigger',
      description: 'A discoverable trigger.',
    });
    lookable.hidden = 'lookable';

    handleSceneClick(fixture.scene, 215, 155);
    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Lookable Trigger' })
    );

    fixture.messages.length = 0;
    fixture.scene.removeTriggerbox(lookable);
    const examinable = fixture.addTriggerbox('examinable_trigger', {
      title: 'Examinable Trigger',
      description: 'A secret trigger.',
    });
    examinable.hidden = 'examinable';

    handleSceneClick(fixture.scene, 215, 155);
    expect(fixture.messages).toHaveLength(0);
  });

  it('does not reveal a hidden spatial child protected by a LOOK relation override on click', () => {
    const fixture = createSceneFixture();
    fixture.addPlayer('Hero', 0, 0);
    fixture.addEntity('sofa', { title: 'Sofa' });
    const key = fixture.addEntity('key', {
      title: 'Key',
      description: 'A hidden key.',
      spatial: { parentNodeId: 'sofa', relation: 'under' },
    });
    key.x = 100;
    key.hidden = 'lookable';
    fixture.textAssets.setParserCommands([
      {
        id: 'look_under_sofa_override',
        phrases: ['look under sofa'],
        arguments: [],
        scenes: [fixture.scene.id],
        override: { action: 'look', targetId: 'sofa', relation: 'under' },
        plan: [{ type: 'showText', text: 'The underside stays a mystery.' }],
      } satisfies ParserCommandSpec,
    ]);

    handleSceneClick(fixture.scene, GAME_DESIGN_WIDTH / 2 + 100, GAME_DESIGN_HEIGHT / 2 - 5);

    expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(false);
    expect(fixture.messages).toContain('The underside stays a mystery.');
  });

  it('does not apply a relation-scoped look override to a plain click on its anchor', () => {
    const fixture = createSceneFixture();
    fixture.addPlayer('Hero', 0, 0);
    fixture.addEntity('sofa', { title: 'Sofa' });
    const key = fixture.addEntity('key', {
      title: 'Key',
      description: 'A hidden key.',
      spatial: { parentNodeId: 'sofa', relation: 'under' },
    });
    key.x = 100;
    key.hidden = 'lookable';
    fixture.textAssets.setParserCommands([
      {
        id: 'look_under_sofa_override',
        phrases: ['look under sofa'],
        arguments: [],
        scenes: [fixture.scene.id],
        override: { action: 'look', targetId: 'sofa', relation: 'under' },
        plan: [{ type: 'showText', text: 'The underside stays a mystery.' }],
      } satisfies ParserCommandSpec,
    ]);

    handleSceneClick(fixture.scene, GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2 - 5);

    expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(false);
    expect(fixture.messages.at(-1)).toBe(
      fixture.game.text('engine.click_you_see', { title: 'Sofa' })
    );
  });

  it('does not reveal or show the title of a hidden inspection-only click target', () => {
    const fixture = createSceneFixture();
    const target = fixture.addEntity('inspection_only', {
      title: 'Blocked Item',
      description: 'Hidden behind a blocker.',
      components: [{ type: 'Blocker', inspectionOnly: true }],
    });
    target.hidden = 'lookable';

    handleSceneClick(fixture.scene, GAME_DESIGN_WIDTH / 2, GAME_DESIGN_HEIGHT / 2 - 5);

    expect(fixture.scene.isHiddenEntityRevealed(target)).toBe(false);
    expect(fixture.messages).not.toContain(
      fixture.game.text('engine.click_you_see', { title: 'Blocked Item' })
    );
  });

  it('moves the player when clicking a walkbox instead of showing its floor title', () => {
    const fixture = createSceneFixture();
    fixture.addPlayer('Hero', 100, 100);
    fixture.addWalkbox('wb_floor');

    handleSceneClick(fixture.scene, 320, 180);

    expect(fixture.messages).toHaveLength(0);
    expect(fixture.scene.player?.getMoveResult().status).toBe('started');
    expect(fixture.scene.player?.target).not.toBeNull();
    expect(fixture.scene.player?.visualTarget).toBeNull();
  });

  it('click-to-move uses route planning around blocking colliders', () => {
    const fixture = createSceneFixture();
    setGameDesignResolution(640, 360);
    const player = fixture.addPlayer('Hero', -80, 0);
    player.colliderWidth = 4;
    player.colliderHeight = 4;
    player.speed = 1;
    const floor = fixture.addWalkbox('wb_floor');
    floor.poly = [
      { x: -100, y: -50 },
      { x: 100, y: -50 },
      { x: 100, y: 50 },
      { x: -100, y: 50 },
    ];

    const obstacle = new Entity(fixture.game as any, 0, 20, 10, 10, 'Blocker');
    obstacle.colliderWidth = 20;
    obstacle.colliderHeight = 40;
    fixture.scene.addEntity(obstacle);

    handleSceneClick(fixture.scene, 400, 180);

    expect(player.getMoveResult().status).toBe('started');
    expect(player.getMoveResult().route.length).toBeGreaterThan(1);
  });

  it('moves the player when clicking a Quad object with a Walkbox component instead of showing SEE title', () => {
    const fixture = createSceneFixture();
    fixture.addPlayer('Hero', 100, 100);
    const quad = new QuadObject(fixture.game as any, 'QuadFloor');
    quad.vertices = [
      { x: 0, y: 0, p: 1.0 },
      { x: 640, y: 0, p: 1.0 },
      { x: 640, y: 360, p: 1.0 },
      { x: 0, y: 360, p: 1.0 },
    ];
    quad.components = [{ type: 'WalkBox', mode: 'Invert' }];
    fixture.scene.addEntity(quad);
    fixture.textAssets.setObject('QuadFloor', { title: 'Quad Floor Title' });

    handleSceneClick(fixture.scene, 320, 180);

    expect(fixture.messages).toHaveLength(0);
    expect(fixture.scene.player?.getMoveResult().status).toBe('started');
    expect(fixture.scene.player?.target).not.toBeNull();
  });
});
