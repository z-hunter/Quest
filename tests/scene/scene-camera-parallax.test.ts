import { describe, expect, it } from 'vitest';
import { updateSceneCamera } from '../../src/scene/SceneCamera';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('Scene camera parallax centering', () => {
  it('centers a parallaxed Player in screen space rather than raw world space', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 100, 100);
    player.parallax = 0.5;
    fixture.scene.cameraSpeed = 5;

    updateSceneCamera(fixture.scene, 200, { centeringDirX: 0, centeringDirY: 0 });

    expect(fixture.scene.camera.x).toBeCloseTo((100 + fixture.scene.camDeadzoneX) / 0.5, 6);
    expect(fixture.scene.camera.y).toBeCloseTo(
      (100 - player.height / 2 + fixture.scene.camDeadzoneY) / 0.5,
      6
    );
  });

  it('preserves the legacy camera target at P=1', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 100, 100);
    fixture.scene.cameraSpeed = 5;

    updateSceneCamera(fixture.scene, 200, { centeringDirX: 0, centeringDirY: 0 });

    expect(fixture.scene.camera.x).toBeCloseTo(100 + fixture.scene.camDeadzoneX, 6);
    expect(fixture.scene.camera.y).toBeCloseTo(
      100 - player.height / 2 + fixture.scene.camDeadzoneY,
      6
    );
  });

  it('does not reverse camera follow when surface parallax jitters at the deadzone edge', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 100, 100);
    fixture.scene.cameraSpeed = 5;
    let state = { centeringDirX: 0, centeringDirY: 0 };
    const cameraPositions: number[] = [];

    for (let frame = 0; frame < 240; frame++) {
      player.parallax = frame % 2 === 0 ? 0.5 : 0.50001;
      state = updateSceneCamera(fixture.scene, 1000 / 60, state);
      if (frame >= 120) cameraPositions.push(fixture.scene.camera.x);
    }

    expect(Math.max(...cameraPositions) - Math.min(...cameraPositions)).toBeLessThan(1);
  });

  it('holds position when an active follow target crosses behind within the hysteresis band', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 49, 74);
    fixture.scene.camera.x = 100;
    fixture.scene.camera.y = 100;
    fixture.scene.cameraSpeed = 1;

    const state = updateSceneCamera(fixture.scene, 1000, {
      centeringDirX: 1,
      centeringDirY: 1,
    });

    expect(fixture.scene.camera).toMatchObject({ x: 100, y: 100 });
    expect(state).toEqual({ centeringDirX: 0, centeringDirY: 0 });
    expect(player.x).toBe(49);
  });

  it('uses a stable authored player offset instead of depth-scaled height', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 100, 100);
    player.baseHeight = 100;
    player.modelScale = 1;
    player.scale = 0.5;
    fixture.scene.cameraSpeed = 1;

    updateSceneCamera(fixture.scene, 1000, { centeringDirX: 0, centeringDirY: 0 });

    expect(fixture.scene.camera.y).toBeCloseTo(80, 6);
  });

  it('keeps the camera offset when the active sprite changes dimensions', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 100, 100);
    player.baseHeight = 100;
    player.modelScale = 1;
    fixture.scene.cameraSpeed = 1;

    const state = updateSceneCamera(fixture.scene, 1000, {
      centeringDirX: 0,
      centeringDirY: 0,
    });
    player.baseHeight = 200;
    updateSceneCamera(fixture.scene, 1000, state);

    expect(fixture.scene.camera.y).toBeCloseTo(80, 6);
  });
});
