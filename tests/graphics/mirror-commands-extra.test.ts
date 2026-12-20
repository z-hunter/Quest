import { describe, expect, it } from 'vitest';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { buildMirrorCommands } from '../../src/graphics/MirrorCommands';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

const view = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };

function createMirror() {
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
  return { game, scene, host, component };
}

describe('buildMirrorCommands ordering and invalid geometry', () => {
  it('sorts first by layer, then by reflected depth from far to near', () => {
    const { game, scene, host, component } = createMirror();
    const near = new Entity(game, 0, 0, 40, 60, 'near');
    near.parallax = 0.8;
    near.layer = 0;
    const far = new Entity(game, 0, 0, 40, 60, 'far');
    far.layer = 0;
    const higherLayer = new Entity(game, 0, 0, 40, 60, 'higher-layer');
    higherLayer.layer = 1;
    scene.addEntity(near);
    scene.addEntity(far);
    scene.addEntity(higherLayer);

    const result = buildMirrorCommands(scene, host, component, view);

    expect(result?.commands.map(({ source }) => source.name)).toEqual([
      'far',
      'near',
      'higher-layer',
    ]);
    expect(result!.commands[0].depth).toBeGreaterThan(result!.commands[1].depth);
  });

  it('uses the reflected view for Actor artwork and preserves the feet anchor at alternate sizes', () => {
    const { scene, host, component } = createMirror();
    const actor = createSceneFixture().addPlayer('actor');
    actor.x = 0;
    actor.y = 0;
    actor.direction = 'down';
    scene.addEntity(actor);
    const original = buildMirrorCommands(scene, host, component, view)!.commands[0];
    let requested = '';
    const changed = buildMirrorCommands(scene, host, component, view, (_actor, direction) => {
      requested = direction;
      return {
        image: {} as HTMLImageElement,
        frame: { x: 0, y: 0, w: 20, h: 20 },
        flipX: false,
        widthScale: 2,
        heightScale: 2,
      };
    })!.commands[0];
    expect(requested).toBe('up');
    expect(changed.actorVisual).toBeDefined();
    expect(changed.corners[2].screen.y).toBeCloseTo(original.corners[2].screen.y);
    expect(changed.corners[0].screen.y).toBeLessThan(original.corners[0].screen.y);
    expect(actor.direction).toBe('down');
  });

  it('includes a source outside the screen when its reflected polygon overlaps the aperture', () => {
    const { game, scene, host, component } = createMirror();
    const offscreen = new Entity(game, 700, 0, 100, 60, 'offscreen');
    offscreen.parallax = 2;
    scene.addEntity(offscreen);

    const result = buildMirrorCommands(scene, host, component, view);

    expect(view.center.x + offscreen.x - offscreen.width / 2).toBeGreaterThan(view.center.x + 320);
    expect(result?.commands.map(({ source }) => source.name)).toEqual(['offscreen']);
  });

  it('keeps reflection sources in the same active subscene render layer as the host', () => {
    const { game, scene, host, component } = createMirror();
    const background = new Entity(game, 0, 0, 40, 60, 'background');
    const foreground = new Entity(game, 0, 0, 40, 60, 'foreground');
    foreground.groupID = '#focus';
    scene.addEntity(background);
    scene.addEntity(foreground);
    scene.activeSubscene = '#focus';

    expect(
      buildMirrorCommands(scene, host, component, view)?.commands.map(({ source }) => source.name)
    ).toEqual(['background']);
    scene.subsceneEntities.add(host);
    expect(
      buildMirrorCommands(scene, host, component, view)?.commands.map(({ source }) => source.name)
    ).toEqual(['foreground']);
  });

  it('rejects degenerate hosts and hosts viewed from their authored back side', () => {
    const { game, scene, host, component } = createMirror();
    host.width = 0;
    expect(buildMirrorCommands(scene, host, component, view)).toBeNull();

    const quadHost = new QuadObject(game, 'backface');
    quadHost.vertices = [
      { x: -40, y: -40, p: 1 },
      { x: 40, y: -40, p: 1 },
      { x: 40, y: 40, p: 1 },
      { x: -40, y: 40, p: 1 },
    ];
    const backfaceComponent: MirrorComponent = {
      ...component,
      viewport: { kind: 'linked', targetName: quadHost.name },
    };
    quadHost.components = [backfaceComponent];
    scene.addEntity(quadHost);
    quadHost.vertices.reverse();

    expect(buildMirrorCommands(scene, quadHost, backfaceComponent, view)).toBeNull();
  });
});
