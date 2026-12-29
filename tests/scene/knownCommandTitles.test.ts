import { describe, expect, it } from 'vitest';
import { Game } from '../../src/core/Game';
import {
  COMMAND_KNOWLEDGE_INVENTORY_SCOPE,
  CommandKnowledge,
} from '../../src/mechanics/CommandKnowledge';
import { createSceneFixture } from '../fixtures/sceneFactory';

const bindGameApi = (fixture: ReturnType<typeof createSceneFixture>) => {
  const game = fixture.game as any;
  game.commandKnowledge = new CommandKnowledge();
  game.getKnownCommandTitles = Game.prototype.getKnownCommandTitles;
  return game;
};

describe('Game known command titles', () => {
  it('returns only disclosed titles whose objects remain visible and present', () => {
    const fixture = createSceneFixture('hall');
    const game = bindGameApi(fixture);
    const door = fixture.addEntity('door', { title: 'The brass door' });
    const hidden = fixture.addEntity('hidden', { title: 'Hidden relic' });
    game.commandKnowledge.registerDisclosedObject('hall', door.name, 'The brass door');
    game.commandKnowledge.registerDisclosedObject('hall', hidden.name, 'Hidden relic');
    hidden.hidden = 'lookable' as any;

    expect(game.getKnownCommandTitles()).toEqual(['The brass door']);
    hidden.hidden = false as any;
    expect(game.getKnownCommandTitles()).toEqual(['The brass door', 'Hidden relic']);
  });

  it('drops removed and renamed objects and deduplicates titles', () => {
    const fixture = createSceneFixture('hall');
    const game = bindGameApi(fixture);
    const first = fixture.addEntity('first', { title: 'Box' });
    const second = fixture.addEntity('second', { title: 'Box' });
    const renamed = fixture.addEntity('renamed', { title: 'Old name' });
    game.commandKnowledge.registerDisclosedObject('hall', first.name, 'Box');
    game.commandKnowledge.registerDisclosedObject('hall', second.name, 'Box');
    game.commandKnowledge.registerDisclosedObject('hall', renamed.name, 'Old name');
    expect(game.getKnownCommandTitles()).toEqual(['Box', 'Old name']);
    fixture.scene.removeEntity(second);
    fixture.textAssets.setObject(renamed.name, { title: 'New name' });

    expect(game.getKnownCommandTitles()).toEqual(['Box']);
  });

  it('returns known titles for the current scene only after scene transitions', () => {
    const fixture = createSceneFixture('hall');
    const game = bindGameApi(fixture);
    const hallDoor = fixture.addEntity('hall_door', { title: 'Hall door' });
    const next = fixture.addScene('garden', 'Garden');
    const gardenGate = fixture.addEntity('gate', { title: 'Garden gate' });
    fixture.scene.removeEntity(gardenGate);
    next.addEntity(gardenGate);
    fixture.textAssets.setObject('gate', { title: 'Garden gate' });
    game.commandKnowledge.registerDisclosedObject('hall', hallDoor.name, 'Hall door');
    game.commandKnowledge.registerDisclosedObject('garden', gardenGate.name, 'Garden gate');

    expect(game.getKnownCommandTitles()).toEqual(['Hall door']);
    fixture.game.sceneManager.currentScene = next;
    expect(game.getKnownCommandTitles()).toEqual(['Garden gate']);
    fixture.game.sceneManager.currentScene = fixture.scene;
    expect(game.getKnownCommandTitles()).toEqual(['Hall door']);
  });

  it('includes displayed inventory titles and excludes unshown inventory items', () => {
    const fixture = createSceneFixture('hall');
    const game = bindGameApi(fixture);
    const shown = fixture.addEntity('shown', { title: 'Known key' });
    const unshown = fixture.addEntity('unshown', { title: 'Secret coin' });
    const sameTitleSceneObject = fixture.addEntity('scene_key', { title: 'Known key' });
    game.commandKnowledge.registerDisclosedObject('hall', sameTitleSceneObject.name, 'Known key');
    fixture.scene.removeEntity(shown);
    fixture.scene.removeEntity(unshown);
    game.commandKnowledge.registerDisclosedObject('hall', sameTitleSceneObject.name, 'Known key');
    game.inventoryManager.inventory = [shown, unshown];
    game.commandKnowledge.registerDisclosedObject(
      COMMAND_KNOWLEDGE_INVENTORY_SCOPE,
      shown.name,
      'Known key'
    );

    expect(game.getKnownCommandTitles()).toContain('Known key');
    expect(game.getKnownCommandTitles()).not.toContain('Secret coin');

    fixture.scene.removeEntity(sameTitleSceneObject);
    expect(game.getKnownCommandTitles()).toEqual(['Known key']);
    game.inventoryManager.inventory = [];
    expect(game.getKnownCommandTitles()).not.toContain('Known key');
  });
});
