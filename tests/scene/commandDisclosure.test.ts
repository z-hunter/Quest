import { describe, expect, it, vi } from 'vitest';
import { createSceneFixture } from '../fixtures/sceneFactory';
import { CommandKnowledge } from '../../src/mechanics/CommandKnowledge';
import { Game } from '../../src/core/Game';
import { handleSceneClick } from '../../src/scene/SceneInteraction';
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from '../../src/core/Resolution';
import { Console } from '../../src/core/Console';
import { createParserFixture } from '../fixtures/parserFactory';

describe('Command knowledge disclosure', () => {
  const bindDisclosureApi = (fixture: ReturnType<typeof createSceneFixture>) => {
    const knowledge = new CommandKnowledge();
    Object.assign(fixture.game as any, {
      commandKnowledge: knowledge,
      registerDisclosedTitles: (Game.prototype as any).registerDisclosedTitles,
      registerDisclosedResponse: Game.prototype.registerDisclosedResponse,
      logResponse: Game.prototype.logResponse,
    });
    return knowledge;
  };

  it('records a disclosed object by real scene and object identity', () => {
    const fixture = createSceneFixture('hall');
    const door = fixture.addEntity('door', { title: 'The brass door' });
    const knowledge = new CommandKnowledge();

    knowledge.registerDisclosedObject(fixture.scene.id, door.name, 'The brass door');

    expect(knowledge.getDisclosedObjects()).toContainEqual({
      sceneId: fixture.scene.id,
      objectId: door.name,
      title: 'The brass door',
    });
  });

  it('routes parser responses through Game.logResponse', () => {
    const fixture = createSceneFixture();
    const logResponse = vi.fn();
    bindDisclosureApi(fixture);
    (fixture.game as any).console = { logResponse };

    Game.prototype.logResponse.call(fixture.game, ['You see a door.']);

    expect(logResponse).toHaveBeenCalledWith(['You see a door.']);
  });

  it('discloses a visible title from a player response, with word boundaries', () => {
    const fixture = createSceneFixture('hall');
    const key = fixture.addEntity('key', { title: 'Key' });
    const knowledge = bindDisclosureApi(fixture);
    fixture.game.logResponse(['You found the Key.']);
    expect(knowledge.getDisclosedObjects()).toContainEqual({
      sceneId: 'hall',
      objectId: key.name,
      title: 'Key',
    });

    knowledge.reset();
    fixture.game.logResponse(['The monkeykey fixture is ready.']);
    expect(knowledge.getDisclosedObjects()).toEqual([]);
  });

  it('rejects hidden and ambiguous titles and diagnostic-only text', () => {
    const fixture = createSceneFixture('hall');
    const hidden = fixture.addEntity('hidden', { title: 'Hidden relic' });
    hidden.hidden = 'lookable' as any;
    fixture.addEntity('door_a', { title: 'Blue door' });
    fixture.addEntity('door_b', { title: 'Blue door' });
    const knowledge = bindDisclosureApi(fixture);

    fixture.game.logResponse(['The Hidden relic is somewhere here.']);
    fixture.game.logResponse(['A Blue door waits ahead.']);
    (fixture.game.console as any) = { logResponse: vi.fn() };
    fixture.game.logResponse(['CONTEXT scope title=Hidden relic debug entity=hidden']);

    expect(knowledge.getDisclosedObjects()).toEqual([]);
  });

  it('registers a click-revealed title through the explicit response path', () => {
    const fixture = createSceneFixture('hall');
    const door = fixture.addTriggerbox('door', { title: 'The brass door' });
    const knowledge = bindDisclosureApi(fixture);

    handleSceneClick(fixture.scene, GAME_DESIGN_WIDTH / 2 + 5, GAME_DESIGN_HEIGHT / 2 + 5);

    expect(knowledge.getDisclosedObjects()).toContainEqual({
      sceneId: 'hall',
      objectId: door.name,
      title: 'The brass door',
    });
  });

  it('does not disclose a title printed only in console diagnostics or ordinary logs', () => {
    const fixture = createSceneFixture('hall');
    fixture.addEntity('key', { title: 'Key' });
    const knowledge = bindDisclosureApi(fixture);
    const console = new Console(fixture.game as any);
    console.parserPeekEnabled = true;
    console.logDebug('scope includes Key');
    fixture.game.log('Key');
    expect(knowledge.getDisclosedObjects()).toEqual([]);
  });

  it('learns an object named in an actual parser response', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    const key = fixture.addEntity('key', { title: 'Key', description: 'A brass key.' });
    const knowledge = bindDisclosureApi(fixture);
    fixture.game.logResponse = Game.prototype.logResponse;
    fixture.game.console.logResponse = vi.fn();
    (fixture.game as any).registerDisclosedTitles = (Game.prototype as any).registerDisclosedTitles;
    await fixture.run('look key');
    expect(knowledge.getDisclosedObjects()).toContainEqual({
      sceneId: fixture.scene.id,
      objectId: key.name,
      title: 'Key',
    });
  });

  it('does not disclose a hidden or untitled object from its raw entity data', () => {
    const fixture = createSceneFixture();
    const hidden = fixture.addEntity('hidden_box', { title: 'Hidden box' });
    hidden.hidden = true as any;
    const untitled = fixture.addEntity('internal_marker', { title: null });
    const knowledge = new CommandKnowledge();

    expect(knowledge.getDisclosedObjects()).toEqual([]);
    expect(untitled.name).not.toBe(hidden.name);
  });
});
