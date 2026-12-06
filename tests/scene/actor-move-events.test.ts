import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { Actor } from '../../src/entities/Actor';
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
});
