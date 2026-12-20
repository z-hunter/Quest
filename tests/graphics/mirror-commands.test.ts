import { describe, expect, it } from 'vitest';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { buildMirrorCommands } from '../../src/graphics/MirrorCommands';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('mirror draw commands', () => {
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
  it('reflects eligible scene geometry without mutating sources or the camera', () => {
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
});
