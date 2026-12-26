import { describe, expect, it } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { captureMirrorFrameCorners } from '../../src/graphics/MirrorFrame';
import { projectCanvasParallaxPoint } from '../../src/utils/Parallax';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('mirror frame geometry', () => {
  it('captures an Entity draw rectangle and reconstructs its actual screen corners', () => {
    const fixture = createSceneFixture();
    const entity = fixture.addEntity('source');
    entity.x = 100;
    entity.y = 80;
    entity.parallax = 0.5;
    entity.width = 40;
    entity.height = 20;
    const view = { center: { x: 320, y: 180 }, camera: { x: 20, y: -10 }, zoom: 2 };

    const corners = captureMirrorFrameCorners(entity, view)!;
    expect(corners.map(({ screen }) => screen)).toEqual([
      { x: 460, y: 310 },
      { x: 540, y: 310 },
      { x: 540, y: 350 },
      { x: 460, y: 350 },
    ]);
    for (const corner of corners) {
      expect(projectCanvasParallaxPoint(corner.point, view.center, view.zoom)).toEqual(
        corner.screen
      );
    }
  });

  it('preserves actual projected Quad P and refuses unsupported or invalid geometry', () => {
    const { game, scene } = createSceneFixture();
    scene.camera.x = 10;
    scene.camera.zoom = 2;
    const quad = new QuadObject(game, 'surface');
    quad.vertices = [
      { x: 0, y: 0, p: 2 },
      { x: 100, y: 0, p: 1 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    scene.addEntity(quad);
    const view = { center: { x: 320, y: 180 }, camera: { x: 10, y: 0 }, zoom: 2 };
    const corners = captureMirrorFrameCorners(quad, view)!;
    const projected = quad.getProjectedVisualVertices()!;
    expect(corners[0].p).toBeCloseTo(10);
    expect(corners[0].screen.x).toBeCloseTo(320 + 2 * (projected[0].x - 10));
    expect(captureMirrorFrameCorners(quad, { ...view, camera: { x: 11, y: 0 } })).toBeNull();
    quad.box3dFaceIndex = 0;
    expect(captureMirrorFrameCorners(quad, view)).toBeNull();
    quad.box3dFaceIndex = undefined;
    quad.vertices[0].p = 0;
    expect(captureMirrorFrameCorners(quad, view)).toBeNull();
    expect(captureMirrorFrameCorners(quad, { ...view, zoom: 0 })).toBeNull();
  });
});
