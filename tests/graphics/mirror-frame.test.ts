import { describe, expect, it } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { alignMirrorFeet, captureMirrorFrameCorners } from '../../src/graphics/MirrorFrame';
import { projectCanvasParallaxPoint } from '../../src/utils/Parallax';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('mirror frame geometry', () => {
  it('uses the approach axis for scale even when the carrier faces the camera', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'support');
    floor.vertices = [
      { x: -80, y: -20, p: 0.5 },
      { x: 80, y: -20, p: 0.5 },
      { x: 120, y: 20, p: 1 },
      { x: -120, y: 20, p: 1 },
    ];
    floor.components = [{ type: 'Depth scaling controller', min: 0.25, max: 1 }];
    fixture.scene.addEntity(floor);
    const actor = fixture.addPlayer('walker');
    Object.assign(actor, { x: 0, y: 0, parallax: 0.75, scale: 0.5, modelScale: 1 });
    actor.spatial = { relation: 'on', parentNodeId: floor.name };
    const view = { center: { x: 0, y: 0 }, camera: { x: 0, y: 0 }, zoom: 1 };
    const frame = captureMirrorFrameCorners(actor, view)!;
    const plane = { point: { x: 0, y: 0, z: 420 }, normal: { x: 0.6, y: 0, z: -0.8 } };
    const side = alignMirrorFeet(fixture.scene, actor, frame, view, plane, { x: 1, y: 0, z: 0 });
    const normal = alignMirrorFeet(fixture.scene, actor, frame, view, plane);
    const height = (corners: typeof side) => corners[3].point.y - corners[0].point.y;
    expect(height(side)).toBeCloseTo(height(frame));
    expect(height(normal)).toBeCloseTo(height(frame) * 0.6);
  });

  it('bridges only a small gap between a support and a parallel mirror', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'support');
    floor.vertices = [
      { x: -80, y: 10, p: 0.5 },
      { x: 80, y: 10, p: 0.5 },
      { x: 120, y: 20, p: 1 },
      { x: -120, y: 20, p: 1 },
    ];
    fixture.scene.addEntity(floor);
    const entity = fixture.addEntity('prop');
    Object.assign(entity, { x: 0, y: 15, parallax: 0.75 });
    entity.spatial = { relation: 'on', parentNodeId: floor.name };
    const view = { center: { x: 0, y: 0 }, camera: { x: 0, y: 0 }, zoom: 1 };
    const corners = captureMirrorFrameCorners(entity, view)!;
    const base = (y: number, normal = { x: 0, y: -1, z: 0 }) =>
      alignMirrorFeet(fixture.scene, entity, corners, view, { point: { x: 0, y, z: 0 }, normal })[2]
        .point;
    expect(base(16).y).toBeCloseTo(16);
    expect(base(16).z).toBeCloseTo(224);
    expect(base(-20).y).toBeCloseTo(20);
    expect(base(16, { x: 0, y: 0, z: -1 }).y).toBeCloseTo(20);
  });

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
