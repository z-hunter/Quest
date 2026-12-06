import { describe, expect, it, vi } from 'vitest';
import {
  QuadObject,
  createQuadHomography,
  projectQuadGridPoint,
} from '../../src/entities/QuadObject';
import { Actor } from '../../src/entities/Actor';
import { SceneEditor } from '../../src/tools/SceneEditor';
import { createSceneFixture } from '../fixtures/sceneFactory';
import { Theme } from '../../src/utils/Theme';
import { getGameDesignWidth } from '../../src/core/Resolution';
import { projectBox3DPoint } from '../../src/entities/Box3DObject';

describe('Quad surface depth', () => {
  it.each(['Actor', 'Entity'] as const)(
    'projects a bound %s sprite and collider with the floor at zoom',
    (type) => {
      const fixture = createSceneFixture();
      const floor = new QuadObject(fixture.game, 'floor');
      floor.vertices = [
        { x: 0, y: 0, p: 0.5 },
        { x: 100, y: 0, p: 0.5 },
        { x: 100, y: 100, p: 0.5 },
        { x: 0, y: 100, p: 0.5 },
      ];
      floor.components = [{ type: '3d-parallax' }];
      fixture.scene.addEntity(floor);
      const actor =
        type === 'Actor'
          ? new Actor(fixture.game, 50, 50, 30, 60, 'Miles')
          : fixture.addEntity('prop');
      if (type === 'Actor') fixture.scene.addEntity(actor);
      actor.x = actor.y = 50;
      actor.spatial = { parentNodeId: floor.name, relation: 'on' };
      Object.assign(actor, { __surfaceParallaxBinding: { quadName: floor.name, u: 0.5, v: 0.5 } });
      const ctx = {
        save: vi.fn(),
        restore: vi.fn(),
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        lineWidth: 0,
      };
      fixture.game.editor.enabled = true;
      actor.colliderWidth = 12;
      actor.colliderHeight = 6;
      const height = actor.height;
      const collider = actor.colliderWidth;
      fixture.scene.camera.zoom = 2;
      const color = vi.spyOn(Theme, 'mainColor', 'get').mockReturnValue('#fff');
      try {
        actor.render(ctx as unknown as CanvasRenderingContext2D);
        expect(ctx.lineWidth * fixture.scene.camera.zoom).toBeCloseTo(1);
        floor.vertices[2].p = floor.vertices[3].p = 1;
        fixture.scene.camera.zoom = 8;
        actor.render(ctx as unknown as CanvasRenderingContext2D);
        const zoomedHeight = ctx.fillRect.mock.calls[2][3];
        expect(ctx.fillRect.mock.calls[3]).toEqual([49.75, 49.75, 0.5, 0.5]);
        expect(actor.colliderHeight / zoomedHeight).toBeCloseTo(6 / height);
        expect(actor.colliderWidth / ctx.fillRect.mock.calls[2][2]).toBeCloseTo(12 / actor.width);
        expect(ctx.lineWidth * fixture.scene.camera.zoom).toBeCloseTo(1);
        expect(ctx.strokeRect).toHaveBeenLastCalledWith(
          actor.x - actor.colliderWidth / 2,
          actor.y - actor.colliderHeight,
          actor.colliderWidth,
          actor.colliderHeight
        );
        floor.vertices[2].p = floor.vertices[3].p = 0.5;
        fixture.scene.camera.zoom = 2;
      } finally {
        color.mockRestore();
      }
      const [, top, , drawnHeight] = ctx.fillRect.mock.calls[0];
      expect(drawnHeight).toBeCloseTo((height * 2) / 3);
      expect(top + drawnHeight).toBeCloseTo(actor.y);
      expect(ctx.strokeRect).toHaveBeenCalledWith(
        actor.x - actor.colliderWidth / 2,
        actor.y - actor.colliderHeight,
        actor.colliderWidth,
        actor.colliderHeight
      );
      expect(actor.height).toBe(height);
      expect(actor.colliderWidth).toBeCloseTo((collider * 2) / 3);
      expect(actor.colliderHeight).toBeCloseTo(4);
      expect(actor.toJSON()).toMatchObject({ colliderWidth: 12, colliderHeight: 6 });
    }
  );

  it('returns to legacy grid spacing on the same projected corners near collapse', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'flattening-grid');
    quad.vertices = [
      { x: 40, y: 0, p: 0.5 },
      { x: 60, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    fixture.scene.addEntity(quad);
    fixture.scene.camera.y = 192;
    const [a, b, c, d] = quad.getVisualVertices();
    const authoredCompactness = 6000 / 11600;
    const legacy = projectQuadGridPoint(
      a,
      b,
      c,
      d,
      createQuadHomography(a, b, c, d),
      0.25,
      0.5,
      1,
      true,
      true,
      authoredCompactness
    );
    expect(quad.getGridPointAt(0.25, 0.5, true)).toEqual(legacy);
  });

  it('projects for the current zoom and falls back for invalid depth', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'experimental-floor');
    quad.vertices = [
      { x: 20, y: 0, p: 0.5 },
      { x: 60, y: 0, p: 0.5 },
      { x: 60, y: 40, p: 0.5 },
      { x: 20, y: 40, p: 0.5 },
    ];
    fixture.scene.camera.x = 10;
    fixture.scene.addEntity(quad);

    fixture.scene.camera.zoom = 1;
    expect(quad.getVisualVertices()[0].x).toBeCloseTo(25);
    fixture.scene.camera.zoom = 2;
    expect(quad.getVisualVertices()[0].x).toBeCloseTo(20);

    quad.vertices = quad.vertices.map((vertex) => ({ ...vertex, p: -1 }));
    const legacyFallback = quad.getVisualVertices();
    expect(
      legacyFallback.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    ).toBe(true);
  });

  it('uses unit camera zoom for optical Quad projection and bound surface scale', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'optical-floor');
    quad.vertices = [
      { x: 20, y: 0, p: 0.5 },
      { x: 60, y: 0, p: 0.5 },
      { x: 60, y: 40, p: 1 },
      { x: 20, y: 40, p: 1 },
    ];
    fixture.scene.camera.x = 10;
    fixture.scene.camera.y = 5;
    fixture.scene.camera.zoom = 2;
    fixture.scene.addEntity(quad);

    fixture.scene.camera.zoom = 1;
    const unitZoomPoints = quad.getVisualVertices();
    const unitZoomParallax = quad.getParallaxAtGrid(0.5, 0.5);
    fixture.scene.camera.zoom = 2;
    fixture.scene.opticalZoom = true;

    expect(quad.getVisualVertices()).toEqual(unitZoomPoints);
    expect(quad.getSurfaceZoomScale(0.5)).toBe(1);
    expect(quad.getParallaxAtGrid(0.5, 0.5)).toBeCloseTo(unitZoomParallax, 6);
    const center = quad.getGridPointAt(0.5, 0.5, true);
    expect(quad.getSurfaceMetricsAt(center.x, center.y, true)?.u).toBeCloseTo(0.5, 5);
    expect(quad.getSurfaceMetricsAt(center.x, center.y, true)?.v).toBeCloseTo(0.5, 5);

    const source = new QuadObject(fixture.game, 'optical-bound-quad');
    source.parallax = 0.75;
    source.vertices[3].binding = {
      targetName: quad.name,
      type: 'grid',
      gridU: 0.5,
      gridV: 0.5,
    };
    fixture.scene.addEntity(source);
    const boundPoint = quad.getGridPointAt(0.5, 0.5, true, false);
    const boundParallax = quad.getParallaxAtGrid(0.5, 0.5, false);
    source.update(0);
    expect(source.vertices[3].x).toBeCloseTo(
      boundPoint.x + fixture.scene.camera.x * (boundParallax - (quad.parallax ?? 1)),
      6
    );
    expect(source.vertices[3].y).toBeCloseTo(
      boundPoint.y + fixture.scene.camera.y * (boundParallax - (quad.parallax ?? 1)),
      6
    );
    expect(source.vertices[3].p).toBeCloseTo(boundParallax / source.parallax, 6);
    expect(source.vertices[3].binding).toBeUndefined();
  });

  it('matches the ordinary offset at unit strength and retains projection above effective P one', () => {
    const fixture = createSceneFixture();
    const camera = { x: 27, y: -14 };
    const width = getGameDesignWidth();
    const worldPoints = [
      { x: 35, y: 12, z: 30 },
      { x: 105, y: 18, z: 90 },
      { x: 110, y: 90, z: 170 },
      { x: 25, y: 85, z: 220 },
    ];
    const quad = new QuadObject(fixture.game, 'unit-strength-quad');
    quad.vertices = worldPoints.map(({ x, y, z }) => {
      const p = 1 / (1 + z / width);
      return { x: x * p, y: y * p, p };
    });
    fixture.scene.camera.x = camera.x;
    fixture.scene.camera.y = camera.y;
    fixture.scene.camera.zoom = 2.5;
    fixture.scene.opticalZoom = true;
    fixture.scene.box3dPerspective = 1;
    fixture.scene.addEntity(quad);

    const projected = quad.getVisualVertices();
    const expected = worldPoints.map((point) => projectBox3DPoint(point, camera, 1, width));
    projected.forEach((point, index) => {
      expect(point.x).toBeCloseTo(expected[index].x, 6);
      expect(point.y).toBeCloseTo(expected[index].y, 6);
    });

    worldPoints[0] = { ...worldPoints[0], z: -width * 0.95 };
    quad.vertices = worldPoints.map(({ x, y, z }) => {
      const p = 1 / (1 + z / width);
      return { x: x * p, y: y * p, p };
    });
    expect(quad.vertices[0].p).toBeGreaterThan(1);
    const beyondUnitP = quad.getVisualVertices();
    const perspectiveExpected = worldPoints.map((point) =>
      projectBox3DPoint(point, camera, 0.9 / 0.95, width)
    );
    beyondUnitP.forEach((point, index) => {
      expect(point.x).toBeCloseTo(perspectiveExpected[index].x, 6);
      expect(point.y).toBeCloseTo(perspectiveExpected[index].y, 6);
    });
  });

  it.each([0, 0.5, 1, 2])(
    'matches Box3D projection at optical strength %s independently of camera zoom',
    (strength) => {
      const fixture = createSceneFixture();
      const camera = { x: 27, y: -14 };
      const worldPoints = [
        { x: 35, y: 12, z: 30 },
        { x: 105, y: 18, z: 90 },
        { x: 110, y: 90, z: 170 },
        { x: 25, y: 85, z: 220 },
      ];
      const quad = new QuadObject(fixture.game, 'optical-box3d-equivalence');
      quad.vertices = worldPoints.map(({ x, y, z }) => {
        const p = 1 / (1 + z / getGameDesignWidth());
        return { x: x * p, y: y * p, p };
      });
      fixture.scene.camera.x = camera.x;
      fixture.scene.camera.y = camera.y;
      fixture.scene.camera.zoom = 2.5;
      fixture.scene.opticalZoom = true;
      fixture.scene.box3dPerspective = strength;
      fixture.scene.addEntity(quad);

      const expected = worldPoints.map((point) =>
        projectBox3DPoint(point, camera, strength, getGameDesignWidth())
      );
      const projected = quad.getVisualVertices();
      projected.forEach((point, index) => {
        expect(point.x).toBeCloseTo(expected[index].x, 6);
        expect(point.y).toBeCloseTo(expected[index].y, 6);
      });

      fixture.scene.camera.zoom = 1;
      expect(quad.getVisualVertices()).toEqual(projected);
      if (strength === 1) {
        fixture.scene.opticalZoom = false;
        expect(quad.getVisualVertices()).toEqual(projected);
      }
    }
  );

  it('keeps projected corners continuous through the old near-plane cutoff', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'experimental-floor');
    quad.vertices = [
      { x: 20, y: 0, p: 0.7 },
      { x: 60, y: 0, p: 0.7 },
      { x: 80, y: 40, p: 1.65 },
      { x: 0, y: 40, p: 1.65 },
    ];
    fixture.scene.addEntity(quad);
    const pole = 1 / (1 - 1 / 1.65);
    fixture.scene.camera.zoom = pole - 0.001;
    const before = quad.getVisualVertices();
    fixture.scene.camera.zoom = pole + 0.001;
    expect(quad.getVisualVertices()).toEqual(before);
    expect(before[2].y).toBeGreaterThan(40);
  });

  it('keeps optical projection finite across the near-pole strength limit', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'optical-near-pole');
    quad.vertices = [
      { x: 10, y: 0, p: 1.65 },
      { x: 30, y: 0, p: 1.65 },
      { x: 30, y: 20, p: 1.65 },
      { x: 10, y: 20, p: 1.65 },
    ];
    fixture.scene.opticalZoom = true;
    fixture.scene.addEntity(quad);
    const pole = 1 / (1 - 1 / 1.65);
    fixture.scene.box3dPerspective = pole - 0.001;
    const before = quad.getVisualVertices();
    fixture.scene.box3dPerspective = pole + 0.001;
    const after = quad.getVisualVertices();

    expect(after).toEqual(before);
    expect(after.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
  });

  it('uses the full homography for the experimental Quad grid and surface metrics', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'experimental-grid');
    quad.vertices = [
      { x: 0, y: 0, p: 0.7 },
      { x: 100, y: 0, p: 0.7 },
      { x: 80, y: 100, p: 1.65 },
      { x: 20, y: 100, p: 1.65 },
    ];
    fixture.scene.camera.zoom = 2;
    fixture.scene.addEntity(quad);

    const points = quad.getVisualVertices();
    const center = quad.getGridPointAt(0.5, 0.5, true);
    const metrics = quad.getSurfaceMetricsAt(center.x, center.y, true);
    expect(metrics?.u).toBeCloseTo(0.5, 3);
    expect(metrics?.v).toBeCloseTo(0.5, 3);
    expect(quad.getParallaxAtGrid(0.5, 0.5)).toBeGreaterThan(0);
    expect(points).toHaveLength(4);
  });

  it('interpolates parallax through the same perspective-corrected coordinate as the grid', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'floor');
    quad.vertices = [
      { x: 40, y: 0, p: 0.5 },
      { x: 60, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    quad.perspective = true;
    quad.perspectiveAmount = 1;
    fixture.scene.addEntity(quad);

    const correctedMidpoint = quad.getGridPointAt(0.5, 0.5, true);
    expect(quad.getParallaxAt(correctedMidpoint.x, correctedMidpoint.y, true)).toBeCloseTo(0.75, 4);
    expect(quad.getParallaxAtGrid(0.5, 0.5)).toBeCloseTo(0.75, 6);

    quad.perspective = false;
    const flatMidpoint = quad.getGridPointAt(0.5, 0.5, true);
    expect(quad.getParallaxAt(flatMidpoint.x, flatMidpoint.y, true)).toBeCloseTo(0.75, 4);
    expect(quad.getParallaxAtGrid(0.5, 0.5)).toBeCloseTo(0.75, 6);
    expect(correctedMidpoint.y).not.toBeCloseTo(flatMidpoint.y, 4);
  });

  it('materializes legacy grid bindings once and then leaves vertices independent', () => {
    const fixture = createSceneFixture();
    const target = new QuadObject(fixture.game, 'target-floor');
    target.parallax = 1;
    target.perspective = true;
    target.perspectiveAmount = 0.2;
    target.vertices = [
      { x: 40, y: 0, p: 0.5 },
      { x: 60, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];

    const source = new QuadObject(fixture.game, 'bound-wall');
    source.parallax = 0.75;
    source.vertices[3].binding = {
      targetName: target.name,
      type: 'grid',
      gridU: 1,
      gridV: 0.4473684210526316,
    };
    fixture.scene.addEntity(target);
    fixture.scene.addEntity(source);

    const gridV = 0.4473684210526316;
    fixture.scene.camera.x = 20;
    fixture.scene.camera.y = 80;
    source.update(0);

    expect(source.vertices[3].binding).toBeUndefined();
    expect(source.vertices[3].p).toBeCloseTo(
      target.getParallaxAtGrid(1, gridV) / source.parallax,
      6
    );
    const authoredPosition = { ...source.vertices[3] };

    target.vertices[2].x += 100;
    target.vertices[2].y += 100;
    fixture.scene.camera.x = 200;
    fixture.scene.camera.y = 200;
    source.update(0);

    expect(source.vertices[3]).toMatchObject(authoredPosition);
  });

  it('uses the nearest spatial depth-scaling controller', () => {
    const fixture = createSceneFixture();
    fixture.scene.scaling = { enabled: false, min: 0.1, max: 0.1, horizon: 0, front: 100 };
    const first = new QuadObject(fixture.game, 'first-controller');
    first.vertices = [
      { x: 0, y: 0, p: 1 },
      { x: 100, y: 0, p: 1 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    first.components = [{ type: 'Depth scaling controller', min: 0.2, max: 0.6 }];
    const last = new QuadObject(fixture.game, 'last-controller');
    last.vertices = first.vertices.map((vertex) => ({ ...vertex }));
    last.components = [{ type: 'Depth scaling controller', min: 0.4, max: 1.2 }];
    fixture.scene.addEntity(first);
    fixture.scene.addEntity(last);

    const prop = fixture.addEntity('prop');
    prop.x = 50;
    prop.y = 50;
    prop.spatial = { parentNodeId: last.name, relation: 'on' };
    prop.modelScale = 1;
    prop.update(0);

    expect(prop.scale).toBeCloseTo(0.8, 6);
    prop.ignoreScaling = true;
    prop.update(0);
    expect(prop.scale).toBeCloseTo(1, 6);
  });

  it('uses the bound surface depth for scaling independently of camera position', () => {
    const fixture = createSceneFixture();
    fixture.scene.scaling.enabled = false;
    const controller = new QuadObject(fixture.game, 'controller');
    controller.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    controller.components = [{ type: 'Depth scaling controller', min: 0.2, max: 1 }];
    fixture.scene.addEntity(controller);

    const prop = fixture.addEntity('prop');
    prop.x = 50;
    prop.y = 50;
    prop.spatial = { parentNodeId: controller.name, relation: 'on' };
    (prop as any).__surfaceParallaxBinding = { quadName: controller.name, u: 0.5, v: 0.25 };

    prop.update(0);
    expect(prop.scale).toBeCloseTo(0.4, 6);

    fixture.scene.camera.x = 250;
    fixture.scene.camera.y = 400;
    prop.update(0);
    expect(prop.scale).toBeCloseTo(0.4, 6);
  });

  it('scales with the visible depth of a strongly narrowing floor', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: 49, y: 0, p: 0.5 },
      { x: 51, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [{ type: 'Depth scaling controller', min: 0.2, max: 1 }];
    fixture.scene.addEntity(floor);
    const prop = fixture.addEntity('prop');
    prop.x = 50;
    prop.y = 50;
    prop.spatial = { parentNodeId: floor.name, relation: 'on' };
    const depth = floor.getSurfaceMetricsAt(50, 50, false, false)!.v;
    (prop as any).__surfaceParallaxBinding = { quadName: floor.name, u: 0.5, v: depth };
    prop.update(0);
    expect(prop.scale).toBeCloseTo(0.6, 3);
  });

  it('does not bake scene scaling into a controller-managed object when toggled', () => {
    const fixture = createSceneFixture();
    fixture.scene.scaling = { enabled: true, min: 0.2, max: 0.4, horizon: 0, front: 100 };
    const controller = new QuadObject(fixture.game, 'controller');
    controller.vertices = [
      { x: 0, y: 0, p: 1 },
      { x: 100, y: 0, p: 1 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    controller.components = [{ type: 'Depth scaling controller', min: 0.5, max: 1 }];
    fixture.scene.addEntity(controller);

    const prop = fixture.addEntity('prop');
    prop.x = 50;
    prop.y = 50;
    prop.spatial = { parentNodeId: controller.name, relation: 'on' };
    prop.modelScale = 1;
    prop.baseWidth = 100;
    prop.baseHeight = 100;
    prop.update(0);
    expect(prop.scale).toBeCloseTo(0.75, 6);

    SceneEditor.prototype.setScalingEnabled.call({ game: fixture.game }, false);
    prop.update(0);

    expect(prop.scale).toBeCloseTo(0.75, 6);
    expect(prop.width).toBeCloseTo(75, 6);
    expect(prop.baseWidth).toBeCloseTo(100, 6);
  });

  it('does not apply a depth controller to an unlinked object', () => {
    const fixture = createSceneFixture();
    fixture.scene.scaling.enabled = false;
    const controller = new QuadObject(fixture.game, 'controller');
    controller.vertices = [
      { x: -40, y: 0, p: 0.6 },
      { x: 75, y: 0, p: 0.6 },
      { x: 143, y: 74, p: 1 },
      { x: -110, y: 74, p: 1 },
    ];
    controller.components = [{ type: 'Depth scaling controller', min: 0.4, max: 1 }];
    fixture.scene.addEntity(controller);

    const prop = fixture.addEntity('external');
    prop.x = 19;
    prop.y = -1;
    prop.modelScale = 1;
    prop.update(0); // Establishes that the object is outside the controller.

    fixture.scene.camera.y = 190;
    prop.update(0);

    expect(prop.scale).toBe(1);

    prop.y = 70;
    prop.update(0);
    expect(prop.scale).toBe(1);

    prop.spatial = { parentNodeId: controller.name, relation: 'on' };
    prop.update(0);
    expect(prop.scale).not.toBe(1);

    prop.spatial = {};
    prop.update(0);
    expect(prop.scale).toBe(1);
  });

  it('keeps scene depth scaling in world space while a camera inverts a controller Quad', () => {
    const fixture = createSceneFixture();
    fixture.scene.scaling = { enabled: true, min: 0.5, max: 1, horizon: 150, front: 300 };
    const controller = new QuadObject(fixture.game, 'controller');
    controller.vertices = [
      { x: -40, y: 0, p: 0.6 },
      { x: 75, y: 0, p: 0.6 },
      { x: 143, y: 74, p: 1 },
      { x: -110, y: 74, p: 1 },
    ];
    controller.components = [{ type: 'Depth scaling controller', min: 0.4, max: 0.96 }];
    fixture.scene.addEntity(controller);

    const prop = fixture.addEntity('external');
    prop.x = 19;
    prop.y = -1;
    prop.parallax = 0.6;
    prop.update(0);
    expect(prop.scale).toBe(0.5);

    fixture.scene.camera.y = 647; // The controller is fully inverted here.
    prop.update(0);

    expect(prop.scale).toBe(0.5);
  });

  it('uses the same P-based step for Player and routed Actor movement', () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer('Hero', 50, 20);
    player.speed = 10;
    player.parallax = 1;
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: 0, y: 0, p: 1 },
      { x: 100, y: 0, p: 1 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [{ type: 'WalkBox', mode: 'Invert', perspectiveWalk3D: true }];
    fixture.scene.addEntity(floor);

    fixture.game.input.isDown = (key: string) => key === 'ArrowUp';
    player.handlePlayerInput(1);
    expect(Math.hypot(player.x - 50, player.y - 20)).toBeCloseTo(10, 6);

    const npc = new Actor(fixture.game, 10, 50, 10, 10, 'NPC');
    npc.speed = 10;
    npc.parallax = 0.5;
    fixture.scene.addEntity(npc);
    npc.moveTo(90, 50);
    fixture.game.input.isDown = () => false;
    npc.update(1);
    expect(npc.x).toBeCloseTo(16, 6);
  });

  it('uses the controller depth for equal horizontal, vertical and routed steps', () => {
    const step = (y: number, input?: string, zoom = 1) => {
      const fixture = createSceneFixture();
      const actor = fixture.addPlayer('Miles', 50, y);
      actor.speed = 2;
      const floor = new QuadObject(fixture.game, 'floor');
      floor.vertices = [
        { x: 49, y: 0, p: 1 },
        { x: 51, y: 0, p: 1 },
        { x: 100, y: 100, p: 1 },
        { x: 0, y: 100, p: 1 },
      ];
      floor.components = [
        { type: 'WalkBox', mode: 'Invert', perspectiveWalk3D: true },
        { type: '3d-parallax' },
        { type: 'Depth scaling controller', min: 0.2, max: 1 },
      ];
      fixture.scene.addEntity(floor);
      actor.spatial = { parentNodeId: floor.name, relation: 'on' };
      if (zoom !== 1) {
        floor.vertices.forEach((vertex) => {
          vertex.p = 0.5;
        });
        const { u, v } = floor.getSurfaceMetricsAt(50, y)!;
        Object.assign(actor, { __surfaceParallaxBinding: { quadName: floor.name, u, v } });
        fixture.scene.camera.zoom = zoom;
        Object.assign(actor, floor.getGridPointAt(u, v, true));
      }
      const start = { x: actor.x, y: actor.y };
      if (input) {
        fixture.game.input.isDown = (key: string) => key === input;
        actor.handlePlayerInput(1);
      } else {
        actor.moveTo(start.x, start.y + 10);
        actor.update(1);
      }
      return Math.hypot(actor.x - start.x, actor.y - start.y);
    };

    expect(step(50, 'ArrowUp')).toBeCloseTo(1.2, 4);
    expect(step(50, 'ArrowRight')).toBeCloseTo(1.2, 4);
    expect(step(50)).toBeCloseTo(1.2, 4);
    expect(step(25, 'ArrowUp')).toBeCloseTo(0.8, 4);
    expect(step(50, 'ArrowUp', 2)).toBeCloseTo(0.8, 4);
    expect(step(50, 'ArrowRight', 2)).toBeCloseTo(0.8, 4);
    expect(step(50, undefined, 2)).toBeCloseTo(0.8, 4);
  });

  it('applies the perspective derivative to routed movement on a 3d-parallax Quad', () => {
    const createRoutedActor = (y: number) => {
      const fixture = createSceneFixture();
      const actor = new Actor(fixture.game, 50, y, 0, 0, `NPC-${y}`);
      actor.speed = 10;
      fixture.scene.addEntity(actor);

      const quad = new QuadObject(fixture.game, 'perspective-floor');
      quad.vertices = [
        { x: 40, y: 0, p: 1 },
        { x: 60, y: 0, p: 1 },
        { x: 100, y: 100, p: 1 },
        { x: 0, y: 100, p: 1 },
      ];
      quad.components = [
        { type: 'WalkBox', mode: 'Invert', perspectiveWalk3D: true },
        { type: '3d-parallax' },
      ];
      fixture.scene.addEntity(quad);

      actor.moveTo(50, 90);
      actor.update(1);
      return Math.hypot(actor.x - 50, actor.y - y);
    };

    const farStep = createRoutedActor(20);
    const nearStep = createRoutedActor(50);
    expect(farStep).toBeLessThan(nearStep);
  });

  it('scales Quad runtime geometry without mutating authored vertices', () => {
    const fixture = createSceneFixture();
    const controller = new QuadObject(fixture.game, 'controller');
    controller.vertices = [
      { x: 0, y: 0, p: 1 },
      { x: 100, y: 0, p: 1 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    controller.components = [{ type: 'Depth scaling controller', min: 0.5, max: 1 }];
    const target = new QuadObject(fixture.game, 'target');
    target.vertices = [
      { x: 40, y: 40, p: 1 },
      { x: 60, y: 40, p: 1 },
      { x: 60, y: 60, p: 1 },
      { x: 40, y: 60, p: 1 },
    ];
    target.ignoreScaling = false;
    fixture.scene.addEntity(controller);
    fixture.scene.addEntity(target);
    target.spatial = { parentNodeId: controller.name, relation: 'on' };

    target.update(0);

    expect(target.scale).toBeCloseTo(0.75, 6);
    expect(target.vertices[0]).toMatchObject({ x: 40, y: 40 });
    expect(target.getEffectiveVertices()[0]).toMatchObject({ x: 42.5, y: 42.5 });
  });

  it('preserves legacy Quad geometry even when old data stored ignoreScaling as false', () => {
    const fixture = createSceneFixture();
    const legacy = QuadObject.fromJSON(fixture.game, {
      type: 'Quad',
      name: 'legacy-floor',
      ignoreScaling: false,
      vertices: [
        { x: 0, y: 0, p: 1 },
        { x: 100, y: 0, p: 1 },
        { x: 100, y: 100, p: 1 },
        { x: 0, y: 100, p: 1 },
      ],
    });

    expect(legacy.ignoreScaling).toBe(true);
    expect(legacy.toJSON().depthScalingVersion).toBe(1);
  });

  it('keeps an explicit depth-scaling opt-in in the new Quad format', () => {
    const fixture = createSceneFixture();
    const quad = QuadObject.fromJSON(fixture.game, {
      type: 'Quad',
      name: 'new-floor',
      depthScalingVersion: 1,
      ignoreScaling: false,
      vertices: [
        { x: 0, y: 0, p: 1 },
        { x: 100, y: 0, p: 1 },
        { x: 100, y: 100, p: 1 },
        { x: 0, y: 100, p: 1 },
      ],
    });

    expect(quad.ignoreScaling).toBe(false);
  });
});
