import { describe, expect, it } from 'vitest';
import { Actor } from '../../src/entities/Actor';
import { QuadObject } from '../../src/entities/QuadObject';
import { updateSceneCamera } from '../../src/scene/SceneCamera';
import { ThreeDParallaxSystem } from '../../src/systems/ThreeDParallaxSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('Scene camera auto zoom on a 3d-parallax surface', () => {
  it('converges and remains stable for a bound player on a tapered quad', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'tapered-floor');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 200, y: 0, p: 0.5 },
      { x: 150, y: 120, p: 1 },
      { x: 50, y: 120, p: 1 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);

    const player = new Actor(fixture.game, 100, 60, 20, 100, 'Hero');
    player.isPlayer = true;
    player.spatial = { parentNodeId: floor.name, relation: 'on' };
    fixture.scene.addEntity(player);
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });
    expect((player as any).__surfaceParallaxBinding?.quadName).toBe(floor.name);

    Object.assign(fixture.scene, {
      autoCenter: false,
      autoZoom: true,
      autoZoomMinHeight: 55,
      autoZoomMaxHeight: 65,
      autoZoomMin: 0.25,
      autoZoomMax: 2,
      autoZoomThreshold: 2,
      cameraSpeed: 5,
    });

    let state = { centeringDirX: 0, centeringDirY: 0 };
    const heights: number[] = [];
    for (let frame = 0; frame < 360; frame++) {
      state = updateSceneCamera(fixture.scene, 1000 / 60, state);
      ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });
      if (frame >= 300) {
        heights.push(player.getRenderedHeight() * fixture.scene.camera.zoom);
      }
    }

    expect(fixture.scene.camera.zoom).toBeGreaterThan(fixture.scene.autoZoomMin);
    expect(fixture.scene.camera.zoom).toBeLessThan(fixture.scene.autoZoomMax);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(53);
    expect(Math.max(...heights)).toBeLessThanOrEqual(67);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
  });
});
