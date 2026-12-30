import { describe, expect, it } from 'vitest';
import {
  BOX3D_FACE_UV_VERTICES,
  BOX3D_FACE_VERTICES,
  Box3DObject,
  getBox3DProjectionFocal,
  projectBox3DPoint,
} from '../../src/entities/Box3DObject';
import { QuadObject } from '../../src/entities/QuadObject';
import {
  alignMirrorFeet,
  captureBox3DMirrorFrameCorners,
  captureMirrorFrameCorners,
  getMirrorFrameFocalLength,
} from '../../src/graphics/MirrorFrame';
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

  it('captures Box3D face geometry in UV order and reconstructs shared pseudo depth', () => {
    const { game, scene } = createSceneFixture();
    scene.camera.x = 12;
    scene.camera.y = -7;
    scene.camera.zoom = 1.4;
    scene.box3dPerspective = 0.75;
    const box = new Box3DObject(game, 'box');
    Object.assign(box, {
      x: 25,
      y: 30,
      z: 15,
      rotationX: 17,
      rotationY: -11,
      rotationZ: 8,
      bottomWidth: 90,
      topWidth: 75,
      bottomDepth: 80,
      topDepth: 70,
      height: 110,
    });
    scene.addEntity(box);
    const face = new QuadObject(game, 'box-face');
    face.box3dFaceIndex = 3;
    face.spatial = { parentNodeId: box.name, relation: 'in' };
    scene.addEntity(face);
    box.syncFaces(scene);
    const focalLength = getMirrorFrameFocalLength(face, scene)!;
    const view = {
      center: { x: 320, y: 180 },
      camera: { x: 12, y: -7 },
      zoom: 1.4,
      focalLength,
    };
    const corners = captureBox3DMirrorFrameCorners(face, scene, view)!;
    expect(corners).toHaveLength(4);
    expect(corners.map(({ screen }) => screen)).toEqual(
      face.vertices.map((vertex) => ({
        x: view.center.x + view.zoom * (vertex.x - view.camera.x),
        y: view.center.y + view.zoom * (vertex.y - view.camera.y),
      }))
    );
    for (const corner of corners) {
      const projected = projectCanvasParallaxPoint(
        corner.point,
        view.center,
        view.zoom,
        view.focalLength
      )!;
      expect(projected.x).toBeCloseTo(corner.screen.x);
      expect(projected.y).toBeCloseTo(corner.screen.y);
    }
    expect(captureMirrorFrameCorners(face, view, scene)).toEqual(corners);
    expect(captureBox3DMirrorFrameCorners(face, scene, { ...view, zoom: 1 })).toBeNull();

    const faceIndices = BOX3D_FACE_VERTICES[3];
    const uvIndices = BOX3D_FACE_UV_VERTICES[3];
    const focal = getBox3DProjectionFocal(scene.camera, scene.opticalZoom);
    const world = box.getWorldVertices();
    expect(corners.map(({ p }) => p)).toEqual(
      uvIndices.map(
        (index) => projectBox3DPoint(world[index], scene.camera, scene.box3dPerspective, focal).p
      )
    );
    expect(faceIndices).toEqual([1, 5, 6, 2]);
    expect(uvIndices).toEqual([1, 2, 6, 5]);
    scene.box3dPerspective = 0;
    expect(getMirrorFrameFocalLength(face, scene)).toBeNull();
    expect(captureBox3DMirrorFrameCorners(face, scene, view)).toBeNull();
  });
});
