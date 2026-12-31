import { describe, expect, it } from 'vitest';
import { Box3DObject } from '../../src/entities/Box3DObject';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { buildMirrorCommands, getMirrorApproachAxis } from '../../src/graphics/MirrorCommands';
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
  it('keeps viewport-axis Y only for Box3D hosts', () => {
    const component = { type: 'Mirror', approachAxis: 'viewportV' } as MirrorComponent;
    const corners = [
      { point: { x: 0, y: 0, z: 1 }, screen: { x: 0, y: 0 }, p: 1 },
      { point: { x: 10, y: 2, z: 1 }, screen: { x: 10, y: 2 }, p: 1 },
      { point: { x: 10, y: 12, z: 2 }, screen: { x: 10, y: 12 }, p: 1 },
      { point: { x: -3, y: 20, z: 8 }, screen: { x: -3, y: 20 }, p: 1 },
    ];
    const plane = { point: { x: 0, y: 0, z: 5 }, normal: { x: 0, y: 0, z: 1 } };
    expect(getMirrorApproachAxis(component, corners, plane)).toEqual({ x: -3, y: 0, z: 7 });
    expect(getMirrorApproachAxis(component, corners, plane, true)).toEqual({
      x: -3,
      y: 20,
      z: 7,
    });
  });

  it('builds a Box3D face host aperture from its current physical geometry', () => {
    const { game, scene } = createSceneFixture();
    scene.camera.x = 0;
    scene.camera.y = 0;
    scene.camera.zoom = 1;
    const box = new Box3DObject(game, 'box');
    Object.assign(box, {
      x: 0,
      y: 0,
      z: 30,
      rotationX: 12,
      rotationY: 18,
      rotationZ: -5,
    });
    scene.addEntity(box);
    const host = new QuadObject(game, 'box-face');
    host.box3dFaceIndex = 3;
    host.spatial = { parentNodeId: box.name, relation: 'in' };
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    scene.addEntity(host);
    box.syncFaces(scene);
    const frame = buildMirrorCommands(scene, host, component, view);
    expect(frame).not.toBeNull();
    expect(frame?.aperture.map(({ screen }) => screen)).toEqual(
      host.vertices.map((vertex) => ({
        x: view.center.x + (vertex.x - view.camera.x),
        y: view.center.y + (vertex.y - view.camera.y),
      }))
    );
  });

  it('resolves two views of the same Actor without changing its direction', () => {
    const { game, scene, host, component } = createMirror();
    const other = new Entity(game, 0, 100, 400, 400, 'second');
    other.parallax = host.parallax;
    const second: MirrorComponent = { ...component, actorView: 'cameraObserver' };
    other.components = [second];
    scene.addEntity(other);
    const actor = createSceneFixture().addPlayer('actor');
    Object.assign(actor, { x: 0, y: 0, direction: 'down', parallax: 1 });
    scene.addEntity(actor);
    const directions: string[] = [];
    for (const [mirror, settings] of [
      [host, component],
      [other, second],
    ] as const) {
      const frame = buildMirrorCommands(scene, mirror, settings, view, (_, direction) => {
        directions.push(direction);
        return null;
      });
      expect(frame?.commands.map(({ source }) => source)).toEqual([actor]);
    }
    expect(directions).toEqual(['up', 'down']);
    expect(actor.direction).toBe('down');
  });

  it('resolves two views of the same Actor without changing its direction', () => {
    const { game, scene, host, component } = createMirror();
    const other = new Entity(game, 0, 100, 400, 400, 'second');
    other.parallax = host.parallax;
    const second: MirrorComponent = { ...component, actorView: 'cameraObserver' };
    other.components = [second];
    scene.addEntity(other);
    const actor = createSceneFixture().addPlayer('actor');
    Object.assign(actor, { x: 0, y: 0, direction: 'down', parallax: 1 });
    scene.addEntity(actor);
    const directions: string[] = [];
    for (const [mirror, settings] of [
      [host, component],
      [other, second],
    ] as const) {
      const frame = buildMirrorCommands(scene, mirror, settings, view, (_, direction) => {
        directions.push(direction);
        return null;
      });
      expect(frame?.commands.map(({ source }) => source)).toEqual([actor]);
    }
    expect(directions).toEqual(['up', 'down']);
    expect(actor.direction).toBe('down');
  });

  it('clips a crossing Quad at the optical plane while retaining its texture corners', () => {
    const { game, scene, host, component } = createMirror();
    const quad = new QuadObject(game, 'crossing');
    quad.vertices = [
      { x: -40, y: -30, p: 0.4 },
      { x: 40, y: -30, p: 0.4 },
      { x: 80, y: 30, p: 1 },
      { x: -80, y: 30, p: 1 },
    ];
    scene.addEntity(quad);
    const command = buildMirrorCommands(scene, host, component, view)!.commands[0];
    expect(command.corners).toHaveLength(4);
    expect(command.clip).toHaveLength(4);
    expect(command.clip![0].y).toBeCloseTo(view.center.y - 20);
    expect(command.clip![1].x).toBeCloseTo(command.corners[2].screen.x);
    expect(command.clip![1].y).toBeCloseTo(command.corners[2].screen.y);
    quad.vertices.forEach((v) => {
      v.p = 0.4;
    });
    expect(buildMirrorCommands(scene, host, component, view)!.commands).toHaveLength(0);
  });

  it('builds a clipped command for a shallow Quad crossing', () => {
    const { game, scene, host, component } = createMirror();
    const quad = new QuadObject(game, 'shallow');
    scene.addEntity(quad);
    quad.vertices = [
      { x: -40, y: -30, p: 0.4 },
      { x: 40, y: -30, p: 0.4 },
      { x: 80, y: 30, p: 0.5001 },
      { x: -80, y: 30, p: 0.51 },
    ];
    const command = buildMirrorCommands(scene, host, component, view)?.commands.find(
      (item) => item.source === quad
    );
    expect(command?.clip).toHaveLength(4);
    expect(command?.corners).toHaveLength(4);
  });

  it('keeps actors visible at mirror contact and scales supported sprites by reflected depth', () => {
    const { game, scene, host, component } = createMirror();
    const support = new QuadObject(game, 'platform');
    support.vertices = [
      { x: -80, y: -20, p: 0.5 },
      { x: 80, y: -20, p: 0.5 },
      { x: 120, y: 20, p: 1 },
      { x: -120, y: 20, p: 1 },
    ];
    support.components = [{ type: 'Depth scaling controller', min: 0.5, max: 1 }];
    scene.addEntity(support);
    component.viewport = { kind: 'linked', targetName: support.name };
    component.approachAxis = 'edgeConvergence';
    const actor = createSceneFixture().addPlayer('walker');
    const prop = new Entity(game, 0, 0, 40, 60, 'prop');
    for (const entity of [actor, prop]) {
      entity.spatial = { relation: 'on', parentNodeId: support.name };
      scene.addEntity(entity);
    }
    const sample = (y: number, p: number, scale: number) => {
      Object.assign(actor, { x: 0, y, parallax: p, scale });
      const commands = buildMirrorCommands(scene, host, component, view)!.commands;
      const corners = commands.find((command) => command.source === actor)!.corners;
      return corners[2].screen.y - corners[1].screen.y;
    };
    const near = sample(-20, 0.5, 0.5);
    expect(sample(-19.99, 0.5001, 0.5001)).toBeCloseTo(near, 1);
    expect(sample(10, 0.8, 0.8)).toBeLessThan(near);
    Object.assign(prop, { x: 0, y: 10, parallax: 0.8 });
    const commands = buildMirrorCommands(scene, host, component, view)!.commands;
    const feet = (entity: Entity) =>
      commands.find((command) => command.source === entity)!.corners[2].screen.y;
    expect(feet(prop)).toBeCloseTo(feet(actor));
  });

  it('continues both projected side lines when the viewport touches the mirror', () => {
    const { game, scene, host, component } = createMirror();
    const support = new QuadObject(game, 'platform');
    support.vertices = [
      { x: -40, y: -30, p: 0.5 },
      { x: 60, y: -30, p: 0.5 },
      { x: 90, y: 30, p: 1 },
      { x: -100, y: 30, p: 1 },
    ];
    scene.addEntity(support);
    const wall = new QuadObject(game, 'wall');
    wall.vertices = [
      { x: -55, y: -120, p: 1 },
      { x: -40, y: -75, p: 0.5 },
      support.vertices[0],
      support.vertices[3],
    ];
    scene.addEntity(wall);
    component.viewport = { kind: 'linked', targetName: support.name };
    component.approachAxis = 'edgeConvergence';
    const commands = buildMirrorCommands(scene, host, component, view)!.commands;
    const reflected = commands.find((command) => command.source === support)!.corners;
    const reflectedWall = commands.find((command) => command.source === wall)!.corners;
    expect(reflectedWall[3].screen).toEqual(reflected[3].screen);
    const top = reflectedWall[0].screen;
    expect((top.x - view.center.x + 40) * -45 - (top.y - view.center.y + 75) * -15).toBeCloseTo(0);
    expect(top.x).toBeCloseTo(reflectedWall[3].screen.x);
    expect(top.y).toBeLessThan(reflectedWall[3].screen.y);
    for (const [start, end] of [
      [0, 3],
      [1, 2],
    ]) {
      const a = support.vertices[start];
      const b = support.vertices[end];
      const c = reflected[end].screen;
      const dx = c.x - view.center.x - a.x;
      const dy = c.y - view.center.y - a.y;
      expect(dx * (b.y - a.y) - dy * (b.x - a.x)).toBeCloseTo(0);
      expect(dy).toBeLessThan(0);
    }
  });

  it('reflects standing feet at the projected support depth without changing the walking state', () => {
    const { game, scene, host, component } = createMirror();
    const support = new QuadObject(game, 'platform');
    support.vertices = [
      { x: -80, y: -20, p: 0.5 },
      { x: 80, y: -20, p: 0.5 },
      { x: 120, y: 20, p: 1 },
      { x: -120, y: 20, p: 1 },
    ];
    scene.addEntity(support);
    const actor = createSceneFixture().addPlayer('walker');
    Object.assign(actor, { x: 0, y: 10, parallax: 0.8 });
    actor.spatial = { relation: 'on', parentNodeId: support.name };
    scene.addEntity(actor);
    const reflected = buildMirrorCommands(scene, host, component, view)!.commands.find(
      (command) => command.source === actor
    )!;
    const feet = reflected.corners[2].screen;
    expect(feet.y - view.center.y).toBeCloseTo(10 / (4 * 0.875 - 1));
    expect(actor.parallax).toBe(0.8);
    expect(actor.y).toBe(10);
  });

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
