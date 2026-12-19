import { afterEach, describe, expect, it } from 'vitest';
import { ScriptRegistry } from '../../src/core/ScriptRegistry';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { ScriptEventSystem } from '../../src/systems/ScriptEventSystem';
import '../../src/scripts/game/window_near_parallax_fade';
import { createSceneFixture } from '../fixtures/sceneFactory';

const SCRIPT_ID = 'window_near_parallax_fade';

afterEach(() => ScriptRegistry.stop(SCRIPT_ID));

describe('window_near_parallax_fade', () => {
  it('fades with parallax without disabling the object', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    player.parallax = 0.4;
    const window = new QuadObject(fixture.game, 'Window');
    window.interactions = { onactormove: SCRIPT_ID };
    window.interactionParams = { onactormove: '0.5' };
    fixture.scene.addEntity(window);

    ScriptEventSystem.dispatchOnSceneEnter(fixture.game as any, fixture.scene);
    expect(window.runtimeOpacity).toBe(0);

    player.parallax = 0.8;
    ScriptEventSystem.dispatchOnActorMove(
      fixture.game as any,
      fixture.scene,
      player,
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    );
    for (let i = 0; i < 25; i++) ScriptRegistry.update(16, fixture.scene.id);
    expect(window.runtimeOpacity).toBe(1);
    expect(window.disabled).toBe(false);

    player.parallax = 0.4;
    ScriptEventSystem.dispatchOnActorMove(
      fixture.game as any,
      fixture.scene,
      player,
      { x: 1, y: 0 },
      { x: 2, y: 0 }
    );
    for (let i = 0; i < 25; i++) ScriptRegistry.update(16, fixture.scene.id);
    expect(window.runtimeOpacity).toBe(0);
    expect(window.disabled).toBe(false);
  });

  it('skips disabled objects and disposes their running scripts', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    player.parallax = 0.8;
    const window = new QuadObject(fixture.game, 'Window');
    window.interactions = { onactormove: SCRIPT_ID };
    window.interactionParams = { onactormove: '0.5' };
    window.disabled = true;
    fixture.scene.addEntity(window);

    ScriptEventSystem.dispatchOnSceneEnter(fixture.game as any, fixture.scene);
    ScriptEventSystem.dispatchOnActorMove(
      fixture.game as any,
      fixture.scene,
      player,
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    );
    expect(window.runtimeOpacity).toBeNull();
    expect(ScriptRegistry.isRunning(SCRIPT_ID, fixture.scene.id)).toBe(false);

    window.disabled = false;
    ScriptEventSystem.dispatchOnActorMove(
      fixture.game as any,
      fixture.scene,
      player,
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    );
    expect(ScriptRegistry.isRunning(SCRIPT_ID, fixture.scene.id)).toBe(true);

    ScriptRegistry.update(16, fixture.scene.id);
    const opacityBeforeDisable = window.runtimeOpacity;
    window.disabled = true;
    player.parallax = 0.4;
    ScriptRegistry.update(16, fixture.scene.id);
    expect(ScriptRegistry.isRunning(SCRIPT_ID, fixture.scene.id)).toBe(false);
    expect(window.runtimeOpacity).toBe(opacityBeforeDisable);

    window.disabled = false;
    ScriptRegistry.update(400, fixture.scene.id);
    expect(window.runtimeOpacity).toBe(opacityBeforeDisable);
  });

  it('runs on Static Entity objects with a single decimal threshold parameter', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    player.parallax = 0.9;
    const cityView = new Entity(fixture.game, 0, 0, 10, 10, 'city_view2');
    cityView.interactions = { onactormove: SCRIPT_ID };
    cityView.interactionParams = { onactormove: '0.99' };
    fixture.scene.addEntity(cityView);

    expect(cityView.type).toBe('Static');
    expect(ScriptRegistry.parseParams(cityView.interactionParams.onactormove)).toEqual([0.99]);
    ScriptEventSystem.dispatchOnSceneEnter(fixture.game as any, fixture.scene);
    expect(cityView.runtimeOpacity).toBe(0);

    player.parallax = 1;
    ScriptEventSystem.dispatchOnActorMove(
      fixture.game as any,
      fixture.scene,
      player,
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    );
    for (let i = 0; i < 25; i++) ScriptRegistry.update(16, fixture.scene.id);
    expect(cityView.runtimeOpacity).toBe(1);
  });
});
