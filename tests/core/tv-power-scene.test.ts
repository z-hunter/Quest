import { afterEach, describe, expect, it } from 'vitest';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import '../../src/scripts/game/tv_glow';
import '../../src/scripts/game/tv_power_changed';
import { StateEventSystem } from '../../src/systems/StateEventSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

afterEach(() => {
  ScriptRegistry.stop('tv_glow');
  ScriptRegistry.stop('tv_power_changed');
});

describe('TV power scripts by scene', () => {
  it('updates and stops the glow in the TV scene only', () => {
    const fixture = createSceneFixture('player_scene');
    const backgroundScene = fixture.addScene('background_scene');
    const playerGlow = new QuadObject(fixture.game, 'player_glow');
    playerGlow.groupID = '#tv_glow';
    fixture.scene.addEntity(playerGlow);
    const backgroundGlow = new QuadObject(fixture.game, 'background_glow');
    backgroundGlow.groupID = '#tv_glow';
    backgroundScene.addEntity(backgroundGlow);
    const tv = new Entity(fixture.game, 0, 0, 10, 10, 'background_tv');
    tv.components = [{ type: 'State', id: 'power', valueType: 'string', initialValue: 'off' }];
    tv.interactions = { 'state:power': 'tv_power_changed' };
    backgroundScene.addEntity(tv);

    ScriptRegistry.execute('tv_glow', { game: fixture.game, scene: fixture.scene });
    StateEventSystem.setState(fixture.game, tv, 'power', 'on');

    expect(backgroundGlow.disabled).toBe(false);
    expect(ScriptRegistry.isRunning('tv_glow', 'background_scene')).toBe(true);
    expect(ScriptRegistry.isRunning('tv_glow', 'player_scene')).toBe(true);

    StateEventSystem.setState(fixture.game, tv, 'power', 'off');

    expect(backgroundGlow.disabled).toBe(true);
    expect(ScriptRegistry.isRunning('tv_glow', 'background_scene')).toBe(false);
    expect(ScriptRegistry.isRunning('tv_glow', 'player_scene')).toBe(true);
  });
});
