import { describe, expect, it } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { Actor } from '../../src/entities/Actor';
import { createSceneFixture } from '../fixtures/sceneFactory';

function addWalkboxSurface(
  fixture: ReturnType<typeof createSceneFixture>,
  name: string,
  x: number
) {
  const quad = new QuadObject(fixture.game, name);
  quad.vertices = [
    { x, y: 0, p: 1 },
    { x: x + 100, y: 0, p: 1 },
    { x: x + 100, y: 100, p: 1 },
    { x, y: 100, p: 1 },
  ];
  quad.components = [{ type: 'WalkBox', mode: 'Invert' }];
  fixture.scene.addEntity(quad);
  return quad;
}

describe('Quad WalkBox spatial ownership', () => {
  it('assigns only Actors to a WalkBox Quad during scene updates', () => {
    const fixture = createSceneFixture();
    const floor = addWalkboxSurface(fixture, 'floor', 0);
    const actor = fixture.addPlayer('Hero', 50, 50);
    const prop = fixture.addEntity('prop');
    prop.x = 50;
    prop.y = 50;

    fixture.scene.update(0);

    expect(actor.spatial).toEqual({ parentNodeId: floor.name, relation: 'on' });
    expect(prop.spatial).toEqual({});
  });

  it('keeps the current surface at an edge, then transfers or clears ownership', () => {
    const fixture = createSceneFixture();
    const left = addWalkboxSurface(fixture, 'left', 0);
    const right = addWalkboxSurface(fixture, 'right', 100);
    const actor = fixture.addPlayer('Hero', 50, 50);

    fixture.scene.update(0);
    expect(actor.spatial.parentNodeId).toBe(left.name);

    actor.x = 101;
    fixture.scene.update(0);
    expect(actor.spatial.parentNodeId).toBe(left.name);

    actor.x = 103;
    fixture.scene.update(0);
    expect(actor.spatial.parentNodeId).toBe(right.name);

    actor.x = 250;
    fixture.scene.update(0);
    expect(actor.spatial).toEqual({});
  });

  it('keeps depth scaling across a seam with and without a previous owner', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.x = 40;
    fixture.scene.scaling.enabled = false;
    const left = addWalkboxSurface(fixture, 'left', 0);
    const right = addWalkboxSurface(fixture, 'right', 101);
    for (const [quad, scale] of [
      [left, 0.3],
      [right, 0.6],
    ] as const) {
      quad.vertices.forEach((vertex) => {
        vertex.p = 0.5;
      });
      quad.components.push(
        { type: '3d-parallax' },
        { type: 'Depth scaling controller', min: scale, max: scale }
      );
    }
    const actor = fixture.addPlayer('Hero', 95, 50);
    actor.parallax = 0.5;

    fixture.scene.update(0);
    for (const x of [100, 100.5, 101, 103, 105, 101, 100.5, 98, 95]) {
      actor.x = x;
      fixture.scene.update(0);
      expect([left.name, right.name]).toContain(actor.spatial.parentNodeId);
      expect(actor.scale).toBeCloseTo(actor.spatial.parentNodeId === left.name ? 0.3 : 0.6);
      expect(actor.x).toBeCloseTo(x);
    }
    const spawnedAtSeam = new Actor(fixture.game, 100.5, 50);
    spawnedAtSeam.parallax = 0.5;
    fixture.scene.addEntity(spawnedAtSeam);
    fixture.scene.update(0);
    expect([left.name, right.name]).toContain(spawnedAtSeam.spatial.parentNodeId);
    expect([0.3, 0.6]).toContain(spawnedAtSeam.scale);

    actor.x = 250;
    fixture.scene.update(0);
    fixture.scene.update(0);
    expect(actor.scale).toBe(1);
  });

  it('uses adjacent depth-only Quads over a shared WalkBox with an oblique seam', () => {
    const fixture = createSceneFixture();
    fixture.scene.scaling.enabled = false;
    const walkbox = addWalkboxSurface(fixture, 'shared-walkbox', 0);
    walkbox.vertices[1].x = walkbox.vertices[2].x = 220;
    const left = addWalkboxSurface(fixture, 'left-depth', 0);
    const right = addWalkboxSurface(fixture, 'right-depth', 100);
    left.vertices[2].x = right.vertices[3].x = 120;
    left.components = [{ type: 'Depth scaling controller', min: 0.3, max: 0.3 }];
    right.components = [{ type: 'Depth scaling controller', min: 0.6, max: 0.6 }];
    const actor = fixture.addPlayer('Hero', 90, 50);
    actor.spatial = { parentNodeId: walkbox.name, relation: 'on' };

    for (const [x, owner, scale] of [
      [90, left, 0.3],
      [110, left, 0.3],
      [111, left, 0.3],
      [115, right, 0.6],
      [110, right, 0.6],
      [105, left, 0.3],
    ] as const) {
      actor.x = x;
      fixture.scene.update(0);
      expect(actor.spatial.parentNodeId).toBe(owner.name);
      expect(actor.scale).toBeCloseTo(scale);
    }
    actor.x = 225;
    fixture.scene.update(0);
    expect(actor.scale).toBe(1);
  });

  it('clears only an actor surface relation when its supporting Quad is removed', () => {
    const fixture = createSceneFixture();
    const support = addWalkboxSurface(fixture, 'support', 0);
    const otherSupport = addWalkboxSurface(fixture, 'other-support', 200);
    const actor = fixture.addPlayer('Hero', 50, 50);
    const otherActor = fixture.addPlayer('Other', 250, 50);
    actor.spatial = { parentNodeId: support.name, relation: 'on' };
    otherActor.spatial = { parentNodeId: otherSupport.name, relation: 'on' };

    fixture.scene.removeEntity(support);

    expect(actor.spatial).toEqual({});
    expect(otherActor.spatial).toEqual({ parentNodeId: otherSupport.name, relation: 'on' });
  });
});
