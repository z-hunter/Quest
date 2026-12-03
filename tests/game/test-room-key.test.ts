import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Actor } from '../../src/entities/Actor';
import { Entity } from '../../src/entities/Entity';
import { Triggerbox } from '../../src/entities/Triggerbox';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { SceneManager } from '../../src/scene/SceneManager';
import { handleSceneClick } from '../../src/scene/SceneInteraction';
import { GameSemanticAPI } from '../../src/systems/GameSemanticAPI';
import { StateEventSystem } from '../../src/systems/StateEventSystem';
import type { ParserCommandSpec } from '../../src/mechanics/parserTypes';
import { createParserFixture } from '../fixtures/parserFactory';
import { createSceneFixture } from '../fixtures/sceneFactory';
import '../../src/scripts/game/test_room_place_keys';
import '../../src/scripts/game/test_room_light_changed';

const root = join(process.cwd(), 'public');
const readJson = <T>(path: string): T => JSON.parse(readFileSync(join(root, path), 'utf8')) as T;
const authoredScene = () => readJson<any>('scenes/test_room.json');
const placements = [
  ['Desk', 'under'],
  ['Sofa', 'under'],
  ['sofa_pillow1', 'under'],
  ['sofa_pillow2', 'under'],
  ['TV_cabinet', 'behind'],
  ['shoe_cabinet', 'under'],
  ['shoe_cabinet', 'in'],
  ['clothing', 'in'],
] as const;

function addAuthoredObject(fixture: ReturnType<typeof createSceneFixture>, data: any) {
  if (data.type === 'Triggerbox') {
    const trigger = new Triggerbox(data.poly || [], data.name, data.script || '');
    trigger.load(data);
    fixture.scene.addTriggerbox(trigger);
    return trigger;
  }
  const entity = Entity.fromJSON(fixture.game, data);
  fixture.scene.addEntity(entity);
  return entity;
}

function makeAuthoredParserFixture() {
  const fixture = createParserFixture();
  (fixture.game.assets as any).loadSprite = async () => ({ json: {}, image: null });
  fixture.scene.id = 'test_room';
  fixture.game.sceneManager.currentScene = fixture.scene;
  fixture.game.sceneManager.scenes.clear();
  fixture.game.sceneManager.scenes.set('test_room', fixture.scene);
  fixture.game.sceneManager.sceneRegistry.clear();
  fixture.game.sceneManager.sceneRegistry.set('test_room', {
    id: 'test_room',
    path: 'test_room.json',
    name: "Mile's Home",
    title: "Mile's Home",
    sourceData: null,
    lastIndexed: Date.now(),
  });
  const data = authoredScene();
  fixture.scene.components = data.components.map((component: any) =>
    component.type === 'State' && component.id === 'Light'
      ? { ...component, value: false }
      : component
  );
  fixture.scene.interactions = data.interactions || {};
  const needed = new Set(['keys_Miles_car', ...placements.map(([parent]) => parent)]);
  for (const entityData of [...data.entities, ...data.triggerboxes].filter((entry: any) =>
    needed.has(entry.name)
  )) {
    addAuthoredObject(fixture, entityData);
    fixture.textAssets.setObject(entityData.name, readJson(`text/objects/${entityData.name}.json`));
  }
  fixture.addPlayer();
  const semantic = new GameSemanticAPI(fixture.game as any);
  fixture.game.semantic = semantic;
  fixture.game.lookEntity = (entity) => semantic.lookEntityForActor(fixture.scene.player, entity);
  fixture.game.examineEntity = (entity) =>
    semantic.examineEntityForActor(fixture.scene.player, entity);
  fixture.game.openEntity = (entity) => semantic.openEntityForActor(fixture.scene.player, entity);
  fixture.game.takeEntity = (entity) => semantic.takeEntityForActor(fixture.scene.player, entity);
  StateEventSystem.dispatchSceneStateEvents(fixture.game as any, fixture.scene, 'scene-load');
  fixture.textAssets.setScene('test_room', readJson('text/scenes/test_room.json'));
  const index = readJson<{ commands: string[] }>('text/system/commands/index.json');
  fixture.textAssets.setParserCommands(
    index.commands.map((id) => readJson<ParserCommandSpec>(`text/system/commands/${id}.json`))
  );
  return fixture;
}

function makeRuntimeSceneManager(fixture: ReturnType<typeof createSceneFixture>) {
  vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
  vi.spyOn(SceneManager.prototype as any, 'preloadSwitchSounds').mockResolvedValue(undefined);
  (fixture.game.textAssets as any).preloadScene = async () => {};
  (fixture.game.assets as any).loadSprite = async () => ({ json: {}, image: null });
  (fixture.game.editor as any).refreshHierarchy = () => {};
  const manager = new SceneManager(fixture.game as any);
  (fixture.game as any).sceneManager = manager;
  return manager;
}

afterEach(() => {
  ScriptRegistry.stopAll();
  vi.restoreAllMocks();
});

describe('test_room car key search', () => {
  it('uses each authored random placement with its exact spatial relation', () => {
    const data = authoredScene();
    const fixture = createSceneFixture('test_room');
    (fixture.game.assets as any).loadSprite = async () => ({ json: {}, image: null });
    const scene = fixture.scene;
    for (const entityData of [...data.entities, ...data.triggerboxes].filter((entry: any) =>
      ['keys_Miles_car', ...placements.map(([parent]) => parent)].includes(entry.name)
    )) {
      addAuthoredObject(fixture, entityData);
    }
    const key = scene.findEntity('keys_Miles_car')!;
    key.hidden = 'lookable';
    const random = vi.spyOn(Math, 'random');
    placements.forEach(([parentNodeId, relation], index) => {
      random.mockReturnValue((index + 0.1) / placements.length);
      expect(
        ScriptRegistry.executeSync('test_room_place_keys', { game: fixture.game, scene })
      ).toBe(true);
      expect(key.spatial).toEqual({ parentNodeId, relation });
    });
  });

  it.each(placements)(
    'refuses a dark %s/%s search and reveals the key through the scoped relation command only with light',
    async (parent, relation) => {
      const fixture = makeAuthoredParserFixture();
      const key = fixture.scene.findEntity('keys_Miles_car')!;
      key.hidden = 'lookable';
      key.spatial = { parentNodeId: parent, relation };
      expect(
        fixture.scene.components.find((component: any) => component.type === 'VisualMod')?.enabled
      ).toBe(true);
      expect(
        fixture.scene.components.find((component: any) => component.type === 'State')?.value
      ).toBe(false);
      const anchor = fixture.scene.getObjectByName(parent)!;
      const points = (anchor as any).poly as Array<{ x: number; y: number }> | undefined;
      fixture.scene.player!.x = Number.isFinite(anchor.x)
        ? anchor.x
        : points!.reduce((sum, point) => sum + point.x, 0) / points!.length;
      fixture.scene.player!.y = Number.isFinite(anchor.y)
        ? anchor.y
        : points!.reduce((sum, point) => sum + point.y, 0) / points!.length;
      const targetTitle = fixture.textAssets.getResolvedObjectField(anchor, 'title')!;

      const broadDark = await fixture.run(`examine ${targetTitle}`);
      expect(broadDark.messages.join(' ')).toContain('too dark');
      expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(false);
      const dark = await fixture.run(`look ${relation} ${targetTitle}`);
      expect(dark.messages.join(' ')).toContain('too dark');
      expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(false);

      await fixture.run(`look ${targetTitle}`);
      expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(false);

      await fixture.run('turn on light');
      expect(
        fixture.scene.components.find((component: any) => component.type === 'State')?.value
      ).toBe(true);
      expect(
        fixture.scene.components.find((component: any) => component.type === 'VisualMod')?.enabled
      ).toBe(false);
      const result = await fixture.run(`examine ${targetTitle}`);
      expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(true);
      expect(result.messages.join(' ')).not.toContain('too dark');
      expect(result.messages.join(' ')).toContain('keys to the car');

      if (parent === 'Sofa') {
        const taken = await fixture.run('take keys to the car');
        expect(taken.messages.join(' ')).toContain('picked up');
        expect(fixture.game.inventory).toContain(key);
      }

      await fixture.run('turn off light');
      expect(
        fixture.scene.components.find((component: any) => component.type === 'State')?.value
      ).toBe(false);
      expect(
        fixture.scene.components.find((component: any) => component.type === 'VisualMod')?.enabled
      ).toBe(true);
      const darkAgain = await fixture.run(`look ${relation} ${targetTitle}`);
      expect(darkAgain.messages.join(' ')).toContain('too dark');
      expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(true);
    }
  );

  it('does not reveal a hidden key from a direct mouse click', () => {
    const fixture = makeAuthoredParserFixture();
    const key = fixture.scene.findEntity('keys_Miles_car')!;
    const sofa = fixture.scene.findEntity('Sofa')!;
    key.hidden = 'lookable';
    key.spatial = { parentNodeId: sofa.name, relation: 'under' };
    fixture.scene.camera = { x: 0, y: 0, zoom: 1 };
    fixture.scene.player =
      fixture.scene.player || (fixture.scene.entities.find((e) => e.isPlayer) as any);

    handleSceneClick(fixture.scene, sofa.x + sofa.width / 2 + 320, sofa.y + sofa.height / 2 + 180);

    expect(fixture.scene.isHiddenEntityRevealed(key)).toBe(false);
  });

  it('keeps the first placement across scene re-entry and saved scene restoration', async () => {
    const fixture = createSceneFixture('test_room');
    const manager = makeRuntimeSceneManager(fixture);
    const data = authoredScene();
    expect(data.scripts?.firstEnter).toBe('test_room_place_keys');
    await manager.loadSceneData(data, 'test_room', 'test_room.json', false);
    const scene = manager.currentScene!;
    expect(scene.components.find((component: any) => component.type === 'VisualMod')?.enabled).toBe(
      !scene.components.find((component: any) => component.type === 'State')?.value
    );
    const key = scene.findEntity('keys_Miles_car')!;
    key.hidden = 'lookable';
    const player = new Actor(fixture.game as any, 0, 0, 10, 10, 'Hero');
    player.isPlayer = true;
    scene.addEntity(player);
    scene.player = player;
    manager.activateCurrentSceneScripts();
    const initialPlacement = { ...key.spatial };
    expect(initialPlacement).toMatchObject({
      parentNodeId: expect.any(String),
      relation: expect.any(String),
    });

    const away = createSceneFixture('away');
    manager.addScene(away.scene);
    manager.switchTo('away');
    manager.switchTo('test_room');
    expect(key.spatial).toEqual(initialPlacement);
    expect(manager.getSceneScriptProgress().firstEnteredSceneIds).toContain('test_room');

    const savedScene = scene.toJSON();
    manager.restoreSavedScenes(
      [{ id: 'test_room', path: 'test_room.json', data: savedScene }],
      'test_room',
      manager.getSceneScriptProgress()
    );
    const restoredKey = manager.currentScene!.findEntity('keys_Miles_car')!;
    expect(restoredKey.spatial).toEqual(initialPlacement);
  });
});
