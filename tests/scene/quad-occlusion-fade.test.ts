import { afterEach, describe, expect, it } from 'vitest';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { QuadObject } from '../../src/entities/QuadObject';
import '../../src/scripts/game/quad_occlusion_fade';
import { createSceneFixture } from '../fixtures/sceneFactory';

const SCRIPT_ID = 'quad_occlusion_fade';

afterEach(() => ScriptRegistry.stop(SCRIPT_ID));

describe('quad_occlusion_fade', () => {
  it('finishes fading to zero, ignores brief misses, and restores after sustained clear space', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 50, 50);
    player.parallax = 0.5;
    const quad = new QuadObject(fixture.game, 'Occluder');
    fixture.scene.addEntity(quad);

    ScriptRegistry.execute(SCRIPT_ID, { game: fixture.game, scene: fixture.scene, entity: quad });
    const tick = (count: number) => {
      for (let i = 0; i < count; i++) ScriptRegistry.update(16, fixture.scene.id);
    };

    tick(25);
    expect(quad.runtimeOpacity).toBe(0);

    player.x = 150;
    tick(3);
    expect(quad.runtimeOpacity).toBe(0);

    player.x = 50;
    tick(1);
    expect(quad.runtimeOpacity).toBe(0);

    player.x = 150;
    tick(13);
    expect(quad.runtimeOpacity).toBeGreaterThan(0);
  });
});
