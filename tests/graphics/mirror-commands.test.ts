import { describe, expect, it } from 'vitest';
import { Actor } from '../../src/entities/Actor';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { buildMirrorCommands, getMirrorDistanceOpacity } from '../../src/graphics/MirrorCommands';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('mirror draw commands', () => {
  it('fades sources over the final 20% of authored max-axis distance to the Mirror center', () => {
    const { game } = createSceneFixture();
    const host = new Entity(game, 0, 100, 100, 100, 'mirror');
    const source = new Entity(game, 80, 50, 20, 20, 'source');
    const component: MirrorComponent = {
      type: 'Mirror',
      distanceFadeEnabled: true,
      maxDistancePx: 100,
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };

    expect(getMirrorDistanceOpacity(source, host, component)).toBe(1);
    source.x = 90;
    expect(getMirrorDistanceOpacity(source, host, component)).toBeCloseTo(0.5);
    source.y = 150;
    expect(getMirrorDistanceOpacity(source, host, component)).toBe(0);
    source.x = 90;
    source.y = 50;
    component.distanceFadeEnabled = false;
    expect(getMirrorDistanceOpacity(source, host, component)).toBe(1);
    component.distanceFadeEnabled = true;
    component.maxDistancePx = 0;
    expect(getMirrorDistanceOpacity(source, host, component)).toBe(1);
  });

  it('rejects a carrier viewed from the back according to authored winding', () => {
    const { game, scene } = createSceneFixture();
    const host = new QuadObject(game, 'mirror');
    host.vertices = [
      { x: -40, y: -40, p: 1 },
      { x: 40, y: -40, p: 1 },
      { x: 40, y: 40, p: 1 },
      { x: -40, y: 40, p: 1 },
    ];
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    scene.addEntity(host);
    const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };
    expect(buildMirrorCommands(scene, host, component, view)).not.toBeNull();
    host.vertices.reverse();
    expect(buildMirrorCommands(scene, host, component, view)).toBeNull();
  });
  it('keeps a grazing linked viewport valid without mutating reflected sources', () => {
    const { game, scene } = createSceneFixture();
    const host = new Entity(game, 0, 100, 400, 400, 'mirror');
    host.parallax = 0.5;
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    const source = new Entity(game, 0, 0, 40, 60, 'source');
    scene.addEntity(host);
    scene.addEntity(source);
    const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };
    const before = JSON.stringify({
      host: host.toJSON(),
      source: source.toJSON(),
      camera: scene.camera,
    });
    const result = buildMirrorCommands(scene, host, component, view);
    expect(result?.commands.map(({ source: item }) => item.name)).toEqual(['source']);
    expect(result!.commands[0].corners).toHaveLength(4);
    expect(
      JSON.stringify({ host: host.toJSON(), source: source.toJSON(), camera: scene.camera })
    ).toBe(before);
    component.reflectStatics = false;
    expect(buildMirrorCommands(scene, host, component, view)?.commands).toEqual([]);
  });

  it('accepts serialized Entity props as mirror hosts and sources', () => {
    const { game, scene } = createSceneFixture();
    const host = new Entity(game, 0, 100, 400, 400, 'mirror');
    host.type = 'Entity';
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    const source = new Entity(game, 0, 0, 40, 60, 'source');
    scene.addEntity(host);
    scene.addEntity(source);
    const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };

    expect(buildMirrorCommands(scene, host, component, view)).not.toBeNull();
  });

  it('applies registration calibration after projection without moving the aperture or sources', () => {
    const { game, scene } = createSceneFixture();
    const host = new Entity(game, 0, 100, 400, 400, 'mirror');
    host.parallax = 0.5;
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    const source = new Entity(game, 0, 0, 40, 60, 'source');
    scene.addEntity(host);
    scene.addEntity(source);
    const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };
    const baseline = buildMirrorCommands(scene, host, component, view)!;
    const aperture = baseline.aperture.map(({ screen }) => ({ ...screen }));
    const corners = baseline.commands[0].corners.map(({ screen }) => ({ ...screen }));
    component.registrationOffset = { x: 20, y: -20 };
    const calibrated = buildMirrorCommands(scene, host, component, view)!;
    expect(calibrated.aperture.map(({ screen }) => screen)).toEqual(aperture);
    expect(calibrated.commands[0].corners.map(({ screen }) => screen)).toEqual(
      corners.map(({ x, y }) => ({ x: x + 20, y: y - 20 }))
    );
    expect(source.x).toBe(0);
    expect(source.y).toBe(0);
  });

  it('scales reflected billboards around their feet without scaling Quads', () => {
    const { game, scene } = createSceneFixture();
    const host = new Entity(game, 0, 100, 400, 400, 'mirror');
    host.parallax = 0.5;
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    scene.addEntity(host);
    const source = new Entity(game, 0, 0, 40, 60, 'source');
    source.type = 'Static';
    scene.addEntity(source);
    const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };
    const baseline = buildMirrorCommands(scene, host, component, view)!;
    const original = baseline.commands[0].corners.map(({ screen }) => screen);
    const feet = {
      x: (original[2].x + original[3].x) / 2,
      y: (original[2].y + original[3].y) / 2,
    };

    for (const scale of [0.01, 0.5, 1, 1.5, 2]) {
      component.reflectionScale = scale;
      const current = buildMirrorCommands(scene, host, component, view)!.commands[0].corners.map(
        ({ screen }) => screen
      );
      expect((current[2].x + current[3].x) / 2).toBeCloseTo(feet.x);
      expect((current[2].y + current[3].y) / 2).toBeCloseTo(feet.y);
      expect(Math.abs(current[0].y - current[3].y)).toBeCloseTo(
        Math.abs(original[0].y - original[3].y) * scale
      );
      expect(current.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(
        true
      );
      expect(Math.abs(current[0].y - current[3].y)).toBeGreaterThan(0);
    }
    component.reflectionScale = 1;
    expect(
      buildMirrorCommands(scene, host, component, view)?.commands[0].corners.map(
        ({ screen }) => screen
      )
    ).toEqual(original);
    component.reflectionScale = 2;
    component.registrationOffset = { x: 7, y: -3 };
    const scaled = buildMirrorCommands(scene, host, component, view)!;
    expect(scaled.aperture.map(({ screen }) => screen)).toEqual(
      baseline.aperture.map(({ screen }) => screen)
    );
    const scaledCorners = scaled.commands[0].corners.map(({ screen }) => screen);
    expect((scaledCorners[2].x + scaledCorners[3].x) / 2).toBeCloseTo(feet.x + 7);
    expect((scaledCorners[2].y + scaledCorners[3].y) / 2).toBeCloseTo(feet.y - 3);
    expect(Math.abs(scaledCorners[0].y - scaledCorners[3].y)).toBeCloseTo(
      Math.abs(original[0].y - original[3].y) * 2
    );
    component.registrationOffset = undefined;
    component.preserveSpriteAspect = true;
    component.reflectionScale = 1;
    const aspectBaseline = buildMirrorCommands(scene, host, component, view)!.commands[0].corners;
    component.reflectionScale = 2;
    const aspectScaled = buildMirrorCommands(scene, host, component, view)!.commands[0].corners;
    expect((aspectScaled[2].screen.x + aspectScaled[3].screen.x) / 2).toBeCloseTo(
      (aspectBaseline[2].screen.x + aspectBaseline[3].screen.x) / 2
    );
    expect((aspectScaled[2].screen.y + aspectScaled[3].screen.y) / 2).toBeCloseTo(
      (aspectBaseline[2].screen.y + aspectBaseline[3].screen.y) / 2
    );
    expect(aspectScaled[0].screen.y - aspectScaled[3].screen.y).toBeCloseTo(
      (aspectBaseline[0].screen.y - aspectBaseline[3].screen.y) * 2
    );
  });

  it('keeps Actor feet fixed when its reflected sprite scale changes', () => {
    const { game, scene } = createSceneFixture();
    const host = new Entity(game, 0, 100, 400, 400, 'mirror');
    host.parallax = 0.5;
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      preserveSpriteAspect: true,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    const actor = new Actor(game, 0, 0, 40, 60, 'actor-source');
    actor.parallax = 0.9;
    scene.addEntity(host);
    scene.addEntity(actor);
    const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };
    const baseline = buildMirrorCommands(scene, host, component, view)!;
    const baselineFoot = {
      x: (baseline.commands[0].corners[2].screen.x + baseline.commands[0].corners[3].screen.x) / 2,
      y: (baseline.commands[0].corners[2].screen.y + baseline.commands[0].corners[3].screen.y) / 2,
    };
    actor.x += 24;
    const movedScaleOne = buildMirrorCommands(scene, host, component, view)!.commands[0].corners;
    component.reflectionScale = 2;
    const movedScaleTwo = buildMirrorCommands(scene, host, component, view)!.commands[0].corners;
    const foot = (corners: typeof movedScaleOne) => ({
      x: (corners[2].screen.x + corners[3].screen.x) / 2,
      y: (corners[2].screen.y + corners[3].screen.y) / 2,
    });
    expect(foot(movedScaleTwo).x).toBeCloseTo(foot(movedScaleOne).x);
    expect(foot(movedScaleTwo).y).toBeCloseTo(foot(movedScaleOne).y);
    expect(foot(movedScaleTwo).x - baselineFoot.x).toBeCloseTo(
      foot(movedScaleOne).x - baselineFoot.x
    );
    expect(foot(movedScaleTwo).y - baselineFoot.y).toBeCloseTo(
      foot(movedScaleOne).y - baselineFoot.y
    );
    expect(movedScaleTwo[0].screen.y - movedScaleTwo[3].screen.y).toBeCloseTo(
      (movedScaleOne[0].screen.y - movedScaleOne[3].screen.y) * 2
    );
    for (const scale of [0.5, 1.5]) {
      component.reflectionScale = scale;
      const current = buildMirrorCommands(scene, host, component, view)!.commands[0].corners;
      expect(foot(current).x).toBeCloseTo(foot(movedScaleOne).x);
      expect(foot(current).y).toBeCloseTo(foot(movedScaleOne).y);
      expect(current[0].screen.y - current[3].screen.y).toBeCloseTo(
        (movedScaleOne[0].screen.y - movedScaleOne[3].screen.y) * scale
      );
    }
    expect(
      buildMirrorCommands(scene, host, component, view)!.aperture.map(({ screen }) => screen)
    ).toEqual(baseline.aperture.map(({ screen }) => screen));
  });

  it('does not apply reflectionScale to reflected Quad geometry', () => {
    const { game, scene } = createSceneFixture();
    const host = new Entity(game, 0, 100, 400, 400, 'mirror');
    host.parallax = 0.5;
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    const quad = new QuadObject(game, 'quad-source');
    quad.vertices = [
      { x: -40, y: 10, p: 1 },
      { x: 40, y: 10, p: 1 },
      { x: 40, y: 50, p: 1 },
      { x: -40, y: 50, p: 1 },
    ];
    scene.addEntity(host);
    scene.addEntity(quad);
    const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };
    const baseline = buildMirrorCommands(scene, host, component, view)!;
    component.reflectionScale = 2;
    const scaled = buildMirrorCommands(scene, host, component, view)!;
    expect(scaled.commands[0].corners.map(({ screen }) => screen)).toEqual(
      baseline.commands[0].corners.map(({ screen }) => screen)
    );
  });
});
