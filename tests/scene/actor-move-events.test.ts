import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { Actor } from '../../src/entities/Actor';
import { SceneManager } from '../../src/scene/SceneManager';
import {
  buildScriptEventAddOptions,
  formatInteractionLabel,
  getInteractionKeyForAddValue,
} from '../../src/components/editor/properties/SectionScriptEventsUtils';
import { createSceneFixture } from '../fixtures/sceneFactory';

const SCRIPT_ID = 'test.on_actor_move';

afterEach(() => ScriptRegistry.stop(SCRIPT_ID));

describe('On Actor Move script event', () => {
  it('is available in the Script Events editor with its authored key', () => {
    expect(buildScriptEventAddOptions([])).toContainEqual({
      value: 'onactormove',
      label: 'On Actor Move',
    });
    expect(getInteractionKeyForAddValue('onactormove', [])).toBe('onactormove');
    expect(formatInteractionLabel('onactormove')).toBe('ON ACTOR MOVE');
  });

  it('runs once when an Actor starts moving and passes the attached object and movement positions', () => {
    const fixture = createSceneFixture();
    const host = fixture.addEntity('Occluder');
    host.interactions = { onactormove: SCRIPT_ID };
    const hiddenHost = fixture.addEntity('Hidden occluder');
    hiddenHost.visible = false;
    hiddenHost.interactions = { onactormove: SCRIPT_ID };
    const actor = new Actor(fixture.game, 0, 0, 10, 10, 'NPC');
    fixture.scene.addEntity(actor);
    const calls: any[] = [];
    let moving = true;

    ScriptRegistry.register(SCRIPT_ID, (context) => calls.push(context));
    vi.spyOn(actor, 'update').mockImplementation(() => {
      if (moving) actor.x += 1;
    });

    fixture.scene.update(16);
    fixture.scene.update(16);
    expect(calls).toHaveLength(1);
    expect(calls[0].entity).toBe(host);
    expect(calls[0].args).toMatchObject({
      actor,
      previousPosition: { x: 0, y: 0 },
      position: { x: 1, y: 0 },
    });

    moving = false;
    fixture.scene.update(16);
    moving = true;
    fixture.scene.update(16);
    expect(calls).toHaveLength(2);
  });

  it('dispatches again after the Actor leaves and returns to a scene', () => {
    const fixture = createSceneFixture('cor3');
    const source = fixture.scene;
    const destination = fixture.addScene('test_room');
    const manager = new SceneManager(fixture.game);
    fixture.game.sceneManager = manager;
    manager.currentScene = source;
    manager.scenes.set(source.id, source);
    manager.scenes.set(destination.id, destination);

    const host = fixture.addEntity('Occluder');
    host.interactions = { onactormove: SCRIPT_ID };
    const actor = fixture.addPlayer('Hero');
    const calls: any[] = [];
    ScriptRegistry.register(SCRIPT_ID, (context) => calls.push(context));

    const moving = true;
    vi.spyOn(actor, 'update').mockImplementation(() => {
      if (moving) actor.x += 1;
    });
    source.update(16);
    expect(calls).toHaveLength(1);

    manager.transferActorToScene(actor, destination.id);
    manager.transferActorToScene(actor, source.id);
    source.update(16);

    expect(calls).toHaveLength(2);
    expect(calls[1].args.actor).toBe(actor);
  });
});
