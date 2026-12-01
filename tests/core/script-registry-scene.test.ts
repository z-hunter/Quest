import { afterEach, describe, expect, it } from 'vitest';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { createSceneFixture } from '../fixtures/sceneFactory';

const SCRIPT_ID = 'test.script-registry.scene-scope';

afterEach(() => ScriptRegistry.stop(SCRIPT_ID));

describe('ScriptRegistry scene scope', () => {
  it('passes scene context and stops only the selected scene instance', () => {
    const fixture = createSceneFixture('first');
    const second = fixture.addScene('second');
    const seen: string[] = [];
    ScriptRegistry.register(SCRIPT_ID, ({ api, scene }) => {
      seen.push(scene?.id || 'missing');
      api.setInterval(() => {}, 1000);
    });

    ScriptRegistry.execute(SCRIPT_ID, { game: fixture.game, scene: fixture.scene });
    ScriptRegistry.execute(SCRIPT_ID, { game: fixture.game, scene: second });

    expect(seen).toEqual(['first', 'second']);
    expect(ScriptRegistry.isRunning(SCRIPT_ID, 'first')).toBe(true);
    expect(ScriptRegistry.isRunning(SCRIPT_ID, 'second')).toBe(true);
    expect(ScriptRegistry.isRunning(SCRIPT_ID)).toBe(true);

    ScriptRegistry.stop(SCRIPT_ID, 'first');

    expect(ScriptRegistry.isRunning(SCRIPT_ID, 'first')).toBe(false);
    expect(ScriptRegistry.isRunning(SCRIPT_ID, 'second')).toBe(true);
    expect(ScriptRegistry.isRunning(SCRIPT_ID)).toBe(true);
  });
});
