import { describe, expect, it, vi } from 'vitest';
import { updateSceneCamera } from '../../src/scene/SceneCamera';
import { createSceneFixture } from '../fixtures/sceneFactory';

function setup(height: number) {
  const fixture = createSceneFixture();
  const player = fixture.addPlayer('Hero', 0, 0);
  vi.spyOn(player, 'getRenderedHeight').mockReturnValue(height);
  fixture.scene.autoCenter = false;
  fixture.scene.autoZoom = true;
  fixture.scene.autoZoomMinHeight = 40;
  fixture.scene.autoZoomMaxHeight = 80;
  fixture.scene.autoZoomMin = 0.5;
  fixture.scene.autoZoomMax = 2;
  fixture.scene.autoZoomThreshold = 10;
  fixture.scene.cameraSpeed = 1;
  return fixture;
}

describe('Scene camera auto zoom', () => {
  it('starts zooming only beyond the height thresholds', () => {
    const fixture = setup(30);
    fixture.scene.camera.zoom = 1;
    updateSceneCamera(fixture.scene, 1000, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBe(1);

    (fixture.scene.player!.getRenderedHeight as ReturnType<typeof vi.fn>).mockReturnValue(28);
    updateSceneCamera(fixture.scene, 250, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBeCloseTo(1.107142857, 6);
  });

  it('continues smoothly toward the nearest height boundary after re-entering the threshold band', () => {
    const fixture = setup(100);
    fixture.scene.camera.zoom = 1;
    updateSceneCamera(fixture.scene, 250, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBeCloseTo(0.95, 6);

    (fixture.scene.player!.getRenderedHeight as ReturnType<typeof vi.fn>).mockReturnValue(85);
    updateSceneCamera(fixture.scene, 250, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBeCloseTo(0.94779, 5);
  });

  it('uses cameraSpeed, clamps configured zoom bounds, and works with autoCenter disabled', () => {
    const fixture = setup(10);
    fixture.scene.camera.zoom = 1;
    fixture.scene.cameraSpeed = 2;
    fixture.scene.autoZoomMax = 1.2;
    updateSceneCamera(fixture.scene, 1000, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBe(1.2);
    expect(fixture.scene.camera.x).toBe(0);
    expect(fixture.scene.camera.y).toBe(0);
  });

  it('pauses zoom while editor camera follow is suspended, then resumes when the player moves', () => {
    const fixture = setup(10);
    fixture.scene.camera.zoom = 1;
    (fixture.game as any).editor = { enabled: true };
    fixture.scene.suspendEditorCameraFollow();

    updateSceneCamera(fixture.scene, 1000, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBe(1);

    fixture.scene.player!.x = 1;
    updateSceneCamera(fixture.scene, 1000, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBeGreaterThan(1);
    expect(fixture.scene.editorCameraSuspended).toBe(false);
  });

  it('bases the height trigger on rendered height multiplied by current camera zoom', () => {
    const fixture = setup(25);
    fixture.scene.camera.zoom = 2;
    updateSceneCamera(fixture.scene, 1000, { centeringDirX: 0, centeringDirY: 0 });
    expect(fixture.scene.camera.zoom).toBe(2);
  });
});
