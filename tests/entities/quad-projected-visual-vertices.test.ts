import { describe, expect, it } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { projectCanvasParallaxPoint, unprojectCanvasParallaxPoint } from '../../src/utils/Parallax';
import { createSceneFixture } from '../fixtures/sceneFactory';

function makeQuad() {
  const fixture = createSceneFixture();
  const quad = new QuadObject(fixture.game, 'ProjectionQuad');
  quad.vertices = [
    { x: 100, y: 80, p: 2 },
    { x: 220, y: 80, p: 1 },
    { x: 220, y: 180, p: 1 },
    { x: 100, y: 180, p: 1 },
  ];
  fixture.scene.addEntity(quad);
  return { fixture, quad };
}

describe('Quad projected visual vertices', () => {
  it('returns current draw-space corners and effective local × global P', () => {
    const { fixture, quad } = makeQuad();
    fixture.scene.camera = { x: 12, y: -7, zoom: 1 };
    quad.parallax = 0.8;
    quad.vertices = quad.vertices.map((vertex) => ({ ...vertex, p: 0.5 }));

    const projected = quad.getProjectedVisualVertices();

    expect(projected?.map(({ p }) => p)).toEqual([0.4, 0.4, 0.4, 0.4]);
    expect(projected?.map(({ x, y }) => ({ x, y }))).toEqual(quad.getVisualVertices());
  });

  it('reports the zoom-clamped P used by the existing perspective projection and round-trips the frame points', () => {
    const { fixture, quad } = makeQuad();
    fixture.scene.camera = { x: 23, y: -11, zoom: 2 };
    const center = { x: 320, y: 180 };

    const projected = quad.getProjectedVisualVertices();

    expect(projected?.[0].p).toBeCloseTo(10);
    expect(projected?.slice(1).map(({ p }) => p)).toEqual([1, 1, 1]);
    expect(projected?.map(({ x, y }) => ({ x, y }))).toEqual(quad.getVisualVertices());
    for (const vertex of projected ?? []) {
      const screen = {
        x:
          center.x +
          fixture.scene.camera.zoom * (vertex.x - fixture.scene.camera.x * quad.parallax),
        y:
          center.y +
          fixture.scene.camera.zoom * (vertex.y - fixture.scene.camera.y * quad.parallax),
      };
      const reconstructed = unprojectCanvasParallaxPoint(
        { ...screen, p: vertex.p },
        center,
        fixture.scene.camera.zoom
      );
      expect(reconstructed).not.toBeNull();
      const roundTrip = projectCanvasParallaxPoint(
        reconstructed!,
        center,
        fixture.scene.camera.zoom
      );
      expect(roundTrip?.x).toBeCloseTo(screen.x);
      expect(roundTrip?.y).toBeCloseTo(screen.y);
    }
  });

  it('uses optical perspective strength and rejects invalid P and managed Box3D geometry', () => {
    const { fixture, quad } = makeQuad();
    fixture.scene.camera = { x: 8, y: 4, zoom: 2 };
    fixture.scene.opticalZoom = true;
    fixture.scene.box3dPerspective = 0.5;
    quad.parallax = 0.8;
    quad.vertices = quad.vertices.map((vertex) => ({ ...vertex, p: 0.5 }));

    expect(quad.getProjectedVisualVertices()?.map(({ p }) => p)).toEqual([
      1 / 1.75,
      1 / 1.75,
      1 / 1.75,
      1 / 1.75,
    ]);

    quad.vertices[0].p = 0;
    expect(quad.getProjectedVisualVertices()).toBeNull();
    quad.vertices[0].p = 0.5;
    (quad as any).box3dCameraProjected = true;
    expect(quad.getProjectedVisualVertices()).toBeNull();
    quad.box3dCameraProjected = false;
    quad.box3dFaceIndex = 0;
    expect(quad.getProjectedVisualVertices()).toBeNull();
  });
});
