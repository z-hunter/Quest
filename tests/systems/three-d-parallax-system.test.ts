import { describe, expect, it } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { Entity } from '../../src/entities/Entity';
import { Box3DObject, createBox3DSurfaceAnchor } from '../../src/entities/Box3DObject';
import { SceneManager } from '../../src/scene/SceneManager';
import { ThreeDParallaxSystem } from '../../src/systems/ThreeDParallaxSystem';
import { toVisualPosition } from '../../src/utils/Parallax';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('ThreeDParallaxSystem', () => {
  it('keeps an Entity on the physical Box3D face point after camera movement', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera = { x: 40, y: 20, zoom: 1 };
    const box = new Box3DObject(fixture.game, 'box');
    box.rotationX = box.rotationY = box.rotationZ = 0;
    const face = new QuadObject(fixture.game, 'box_face_2');
    face.box3dFaceIndex = 2;
    face.spatial = { parentNodeId: box.name, relation: 'in' };
    face.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(box as any);
    fixture.scene.addEntity(face);
    box.syncFaces(fixture.scene);

    const prop = fixture.addEntity('prop');
    const point = face.getGridPointAt(0.5, 0.5, true);
    prop.x = point.x;
    prop.y = point.y;
    prop.spatial = { parentNodeId: face.name, relation: 'on', surfaceSide: 'front' };
    ThreeDParallaxSystem.update(face, { type: '3d-parallax' });

    fixture.scene.camera.x = 120;
    fixture.scene.camera.y = -30;
    box.syncFaces(fixture.scene);
    ThreeDParallaxSystem.update(face, { type: '3d-parallax' });

    const binding = (prop as any).__surfaceParallaxBinding;
    const anchor = createBox3DSurfaceAnchor(
      fixture.scene,
      face,
      prop,
      binding.u,
      binding.v,
      'front'
    )!;
    const visual = toVisualPosition(prop, fixture.scene.camera, prop.parallax);
    expect(binding.u).toBeCloseTo(0.5, 5);
    expect(binding.v).toBeCloseTo(0.5, 5);
    expect(prop.parallax).toBeCloseTo(anchor.parallax, 8);
    expect(visual.x).toBeCloseTo(anchor.projected.x, 6);
    expect(visual.y).toBeCloseTo(anchor.projected.y, 6);
    expect((prop as any).__box3dSurfaceAnchor.vertices).toHaveLength(4);
  });

  it('stores the face side and inherits Disabled without losing authored state', () => {
    const fixture = createSceneFixture();
    const box = new Box3DObject(fixture.game, 'box');
    box.rotationX = box.rotationY = box.rotationZ = 0;
    const face = new QuadObject(fixture.game, 'box_face_2');
    face.box3dFaceIndex = 2;
    face.spatial = { parentNodeId: box.name, relation: 'in' };
    face.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(box as any);
    fixture.scene.addEntity(face);
    const prop = fixture.addEntity('prop');
    prop.spatial = { parentNodeId: face.name, relation: 'on', surfaceSide: 'back' };
    box.syncFaces(fixture.scene);
    const point = face.getGridPointAt(0.5, 0.5, true);
    prop.x = point.x;
    prop.y = point.y;
    ThreeDParallaxSystem.update(face, { type: '3d-parallax' });
    expect((prop as any).__box3dSurfaceAnchor.side).toBe('back');
    expect(prop.toJSON().spatial.surfaceSide).toBe('back');

    face.disabled = true;
    box.syncFaces(fixture.scene);
    expect(prop.disabled).toBe(true);
    expect(prop.toJSON().disabled).toBe(false);
    face.disabled = false;
    box.syncFaces(fixture.scene);
    expect(prop.disabled).toBe(false);

    prop.disabled = true;
    face.disabled = true;
    box.syncFaces(fixture.scene);
    face.disabled = false;
    box.syncFaces(fixture.scene);
    expect(prop.disabled).toBe(true);
  });

  it('applies surface parallax to Static objects without moving their visual position', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.x = 20;
    fixture.scene.camera.y = 40;

    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);

    const prop = fixture.addEntity('prop');
    // Loaded legacy scenes deserialize Static objects with type `Entity`.
    prop.type = 'Entity';
    prop.x = 50;
    prop.y = 60;
    prop.spatial = { parentNodeId: floor.name, relation: 'on' };
    const initialVisual = toVisualPosition(
      { x: prop.x, y: prop.y },
      fixture.scene.camera,
      prop.parallax
    );

    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    expect(prop.parallax).toBeCloseTo(0.75, 6);
    expect(toVisualPosition({ x: prop.x, y: prop.y }, fixture.scene.camera, prop.parallax)).toEqual(
      initialVisual
    );
  });

  it('restores a serialized surface anchor before the first scene update', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'anchored-floor');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [
      { type: '3d-parallax' },
      { type: 'Depth scaling controller', min: 0.2, max: 1 },
    ];
    fixture.scene.addEntity(floor);

    const prop = fixture.addEntity('anchored-prop');
    prop.type = 'Static';
    const u = 0.35;
    const v = 0.65;
    const initialPoint = floor.getGridPointAt(u, v, true);
    prop.x = initialPoint.x;
    prop.y = initialPoint.y;
    prop.spatial = { parentNodeId: floor.name, relation: 'on' };
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    const saved = fixture.scene.toJSON() as any;
    const persistedAnchor = saved.entities.find(
      (entity: any) => entity.name === prop.name
    ).surfaceAnchor;
    expect(persistedAnchor.parentNodeId).toBe(floor.name);
    expect(persistedAnchor.u).toBeCloseTo(u, 6);
    expect(persistedAnchor.v).toBeCloseTo(v, 6);
    // Load the authored scene at a different camera position; restoration runs before update().
    saved.camera = { x: 80, y: 25, zoom: 1 };
    const manager = fixture.game.sceneManager as SceneManager;
    const restored = (SceneManager.prototype as any).instantiateScene.call(
      manager,
      'restored',
      saved
    );
    const savedFloor = restored.getObjectByName(floor.name) as QuadObject;
    const savedProp = restored.getObjectByName(prop.name) as Entity;

    const expectedPoint = savedFloor.getGridPointAt(u, v, true);
    const visualPoint = toVisualPosition(savedProp, restored.camera, savedProp.parallax);
    const expectedScale = restored.getDepthScaleFor(savedProp, {
      surface: savedFloor,
      u,
      v,
      y: savedProp.y,
    });
    expect(visualPoint.x).toBeCloseTo(expectedPoint.x, 6);
    expect(visualPoint.y).toBeCloseTo(expectedPoint.y, 6);
    expect(savedProp.scale).toBeCloseTo(savedProp.modelScale * expectedScale, 6);
    expect((savedProp as any).__surfaceParallaxBinding?.u).toBeCloseTo(u, 6);
    expect((savedProp as any).__surfaceParallaxBinding?.v).toBeCloseTo(v, 6);

    persistedAnchor.u = 1;
    const edgeScene = (SceneManager.prototype as any).instantiateScene.call(manager, 'edge', saved);
    const edgeProp = edgeScene.getObjectByName(prop.name);
    expect(edgeProp.__surfaceParallaxBinding?.u).toBe(1);
    expect(edgeProp.scale).toBeCloseTo(savedProp.scale, 5);
  });

  it('only repairs legacy surface anchors close to the Quad edge', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'legacy-floor');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);
    const near = fixture.addEntity('legacy-near');
    near.type = 'Entity';
    near.x = -5;
    near.y = 56;
    near.parallax = 0.8;
    near.spatial = { parentNodeId: floor.name, relation: 'on' };
    const far = fixture.addEntity('legacy-far');
    far.type = 'Static';
    far.x = 150;
    far.y = 150;
    far.spatial = { parentNodeId: floor.name, relation: 'on' };

    const saved = fixture.scene.toJSON();
    expect(
      saved.entities.find((entity) => entity.name === near.name)?.surfaceAnchor
    ).toBeUndefined();
    const restored = (SceneManager.prototype as any).instantiateScene.call(
      fixture.game.sceneManager,
      'legacy-restored',
      saved
    );

    const restoredNear = restored.getObjectByName(near.name);
    expect(restoredNear.__surfaceParallaxBinding?.v).toBeCloseTo(0.6, 6);
    expect(restoredNear.parallax).toBeCloseTo(0.8, 6);
    expect((restored.getObjectByName(far.name) as any).__surfaceParallaxBinding).toBeUndefined();
  });

  it('follows the same perspective-corrected grid point after camera movement', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'perspective-floor');
    floor.vertices = [
      { x: 40, y: 0, p: 0.5 },
      { x: 60, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.perspective = true;
    floor.perspectiveAmount = 1;
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);

    const prop = fixture.addEntity('prop');
    const u = 0.35;
    const v = 0.45;
    const initialPoint = floor.getGridPointAt(u, v, true);
    prop.x = initialPoint.x;
    prop.y = initialPoint.y;
    prop.spatial = { parentNodeId: floor.name, relation: 'on' };
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    fixture.scene.camera.x = 80;
    fixture.scene.camera.y = 30;
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    const expected = floor.getGridPointAt(u, v, true);
    const visual = toVisualPosition({ x: prop.x, y: prop.y }, fixture.scene.camera, prop.parallax);
    expect(visual.x).toBeCloseTo(expected.x, 5);
    expect(visual.y).toBeCloseTo(expected.y, 5);
  });

  it('keeps an Actor route target visually fixed when surface P changes', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.y = 40;
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);
    const actor = fixture.addPlayer('Hero', 50, 60);
    actor.target = { x: 80, y: 80 };
    actor.route = [{ x: 80, y: 80 }];
    actor.spatial = { parentNodeId: floor.name, relation: 'on' };
    const oldTargetVisual = toVisualPosition(actor.target, fixture.scene.camera, actor.parallax);

    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    expect(actor.parallax).toBeCloseTo(0.75, 5);
    expect(actor.target!.x).toBe(80);
    expect(actor.target!.y).toBe(70);
    expect(toVisualPosition(actor.target!, fixture.scene.camera, actor.parallax)).toEqual(
      oldTargetVisual
    );
    expect(toVisualPosition(actor.route[0], fixture.scene.camera, actor.parallax)).toEqual(
      oldTargetVisual
    );
  });

  it('does not rebase a route target twice when actor movement follows a surface P change', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.y = 40;
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);
    const actor = fixture.addPlayer('Hero', 50, 60);
    actor.spatial = { parentNodeId: floor.name, relation: 'on' };
    actor.moveTo(80, 80);
    const routeTargetVisual = toVisualPosition(actor.target!, fixture.scene.camera, actor.parallax);

    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });
    expect(actor.parallax).toBeLessThan(1);

    actor.update(10000, () => true);

    expect(actor.getMoveResult().status).toBe('arrived');
    expect(toVisualPosition(actor, fixture.scene.camera, actor.parallax)).toEqual(
      routeTargetVisual
    );
  });

  it('keeps moveToVisual aimed at its surface point after the camera changes', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'walkable-floor');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 0.5 },
      { x: 0, y: 100, p: 0.5 },
    ];
    floor.components = [{ type: 'WalkBox', mode: 'Add' }, { type: '3d-parallax' }];
    fixture.scene.addEntity(floor);
    const actor = fixture.addPlayer('Hero', 50, 50);
    actor.parallax = 1;
    actor.speed = 1;

    expect(actor.moveToVisual(80, 80).status).toBe('started');

    // The target lies on the P=0.5 surface while the actor is at P=1. The
    // surface point moves left on screen when the camera moves left, so the
    // actor must follow it rather than keep chasing the stale world point.
    fixture.scene.camera.x = -100;
    actor.update(1);

    expect(actor.x).toBeLessThan(50);
  });

  it('plans moveToVisual with the destination surface scaled collider', () => {
    const fixture = createSceneFixture();
    fixture.scene.scaling.enabled = false;
    const floor = new QuadObject(fixture.game, 'narrow-depth-scaled-floor');
    floor.vertices = [
      { x: 45, y: 0, p: 1 },
      { x: 55, y: 0, p: 1 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    floor.components = [
      { type: 'WalkBox', mode: 'Add' },
      { type: '3d-parallax' },
      { type: 'Depth scaling controller', min: 0.1, max: 1 },
    ];
    fixture.scene.addEntity(floor);

    const actor = fixture.addPlayer('Hero', 50, 90);
    actor.colliderWidth = 40;
    actor.colliderHeight = 30;

    expect(fixture.scene.isWalkable(50, 90, actor)).toBe(true);
    expect(fixture.scene.isWalkable(50, 20, actor)).toBe(false);
    expect(
      fixture.scene.isWalkable(50, 20, actor, false, { x: 50, y: 20, width: 10, height: 8 })
    ).toBe(true);
    expect(actor.moveToVisual(50, 20).status).toBe('started');
  });

  it('does not resolve an interior lower-edge point as the P=1 boundary', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.y = 100;
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: 42, y: 5, p: 0.5 },
      { x: 62, y: 6, p: 0.5 },
      { x: 82, y: 112.5, p: 1 },
      { x: -20, y: 113, p: 1 },
    ];
    floor.perspective = true;
    floor.perspectiveAmount = 1;
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);
    const actor = fixture.addPlayer('Hero', 40, 95);
    actor.spatial = { parentNodeId: floor.name, relation: 'on' };
    actor.speed = 1;
    for (let i = 0; i < 7; i++) {
      actor.y += 1;
      ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });
    }

    const visual = toVisualPosition(
      { x: actor.x, y: actor.y },
      fixture.scene.camera,
      actor.parallax
    );
    expect(visual.y).toBeCloseTo(102, 3);
    expect(actor.parallax).toBeGreaterThan(0.97);
    expect(actor.parallax).toBeLessThan(0.99);
  });

  it('keeps an existing surface binding through a visual Quad inversion', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'collapsed-floor');
    floor.vertices = [
      { x: 42.983, y: 3.99, p: 0.5 },
      { x: 63.983, y: 3.99, p: 0.5 },
      { x: 81.936, y: 112.546, p: 1 },
      { x: -20, y: 113, p: 1 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);

    const prop = fixture.addEntity('prop');
    const u = 0.5;
    const v = 0.3;
    const start = floor.getGridPointAt(u, v, true);
    prop.x = start.x;
    prop.y = start.y;
    prop.spatial = { parentNodeId: floor.name, relation: 'on' };
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    // The Quad is a sliver here. Its inverse maps this very grid point to a
    // different (u,v), so the existing binding must take precedence.
    fixture.scene.camera.y = 218;
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    const binding = (prop as any).__surfaceParallaxBinding;
    expect(binding.quadName).toBe(floor.name);
    expect(binding.u).toBeCloseTo(u, 6);
    expect(binding.v).toBeCloseTo(v, 6);
    expect(prop.parallax).toBeCloseTo(floor.getParallaxAtGrid(u, v), 6);
  });

  it('never assigns an unlinked object to a surface, even after camera or world movement', () => {
    const fixture = createSceneFixture();
    const floor = new QuadObject(fixture.game, 'floor');
    floor.vertices = [
      { x: -40, y: 0, p: 0.6 },
      { x: 75, y: 0, p: 0.6 },
      { x: 143, y: 74, p: 1 },
      { x: -110, y: 74, p: 1 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);

    const prop = fixture.addEntity('wall');
    prop.x = 19;
    prop.y = -1; // Deliberately just outside the authored surface.
    prop.parallax = 0.6;
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    fixture.scene.camera.y = 190; // Visual top/bottom edges have crossed.
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    expect((prop as any).__surfaceParallaxBinding).toBeUndefined();
    expect(prop.parallax).toBe(0.6);
    expect(prop.y).toBe(-1);

    prop.y = -0.5;
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });
    expect((prop as any).__surfaceParallaxBinding).toBeUndefined();
  });

  it('preserves initial binding for authored targets when a lower overlapping Quad updates before the top Quad', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.x = 0;
    fixture.scene.camera.y = 0;

    const lowerFloor = new QuadObject(fixture.game, 'lower-floor');
    lowerFloor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    lowerFloor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(lowerFloor);

    const topFloor = new QuadObject(fixture.game, 'top-floor');
    topFloor.vertices = [
      { x: 0, y: 0, p: 0.8 },
      { x: 100, y: 0, p: 0.8 },
      { x: 100, y: 100, p: 1.2 },
      { x: 0, y: 100, p: 1.2 },
    ];
    topFloor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(topFloor);

    const prop = fixture.addEntity('prop');
    prop.type = 'Static';
    prop.x = 50;
    prop.y = 50;
    prop.spatial = { parentNodeId: topFloor.name, relation: 'on' };

    // Lower quad updates first in entity order
    ThreeDParallaxSystem.update(lowerFloor, { type: '3d-parallax' });
    expect((prop as any).__surfaceParallaxBinding).toBeUndefined();

    // Top quad updates second
    ThreeDParallaxSystem.update(topFloor, { type: '3d-parallax' });

    const binding = (prop as any).__surfaceParallaxBinding;
    expect(binding).toBeDefined();
    expect(binding.quadName).toBe('top-floor');
    expect(prop.parallax).toBeCloseTo(topFloor.getParallaxAt(50, 50, true), 6);
  });

  it('applies parent 3d-parallax to opted-in child Quad vertices and tracks camera motion', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.x = 20;
    fixture.scene.camera.y = 40;

    const parent = new QuadObject(fixture.game, 'parent-floor');
    parent.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    parent.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(parent);

    const child = new QuadObject(fixture.game, 'child-quad');
    child.receive3DParallax = true;
    child.spatial = { parentNodeId: parent.name, relation: 'in' };
    child.vertices = [
      { x: 25, y: 25, p: 1 },
      { x: 75, y: 25, p: 1 },
      { x: 75, y: 75, p: 1 },
      { x: 25, y: 75, p: 1 },
    ];
    fixture.scene.addEntity(child);

    const initialVisual = child.vertices.map((vertex) =>
      toVisualPosition(
        { x: vertex.x, y: vertex.y },
        fixture.scene.camera,
        (vertex.p ?? 1) * (child.parallax ?? 1)
      )
    );

    ThreeDParallaxSystem.update(parent, { type: '3d-parallax' });

    const bindings = (child as any).__surfaceParallaxVertexBindings;
    expect(Object.keys(bindings)).toHaveLength(4);
    expect(child.vertices[0].p).toBeCloseTo(parent.getParallaxAt(25, 25, true), 5);
    child.vertices.forEach((vertex, index) => {
      expect(
        toVisualPosition(
          { x: vertex.x, y: vertex.y },
          fixture.scene.camera,
          (vertex.p ?? 1) * (child.parallax ?? 1)
        )
      ).toEqual({
        x: expect.closeTo(initialVisual[index].x),
        y: expect.closeTo(initialVisual[index].y),
      });
    });

    const stableVertices = child.vertices.map((vertex) => ({ ...vertex }));
    const stableBindings = JSON.parse(JSON.stringify(bindings));
    for (let frame = 0; frame < 10; frame++) {
      ThreeDParallaxSystem.update(parent, { type: '3d-parallax' });
    }
    expect(child.vertices).toEqual(stableVertices);
    expect(bindings).toEqual(stableBindings);

    fixture.scene.camera.x = 90;
    fixture.scene.camera.y = 70;
    ThreeDParallaxSystem.update(parent, { type: '3d-parallax' });

    child.vertices.forEach((vertex, index) => {
      const binding = bindings[index];
      const surfacePoint = parent.getGridPointAt(binding.u, binding.v, true);
      const visualPoint = toVisualPosition(
        { x: vertex.x, y: vertex.y },
        fixture.scene.camera,
        (vertex.p ?? 1) * (child.parallax ?? 1)
      );
      expect(visualPoint.x).toBeCloseTo(surfacePoint.x, 5);
      expect(visualPoint.y).toBeCloseTo(surfacePoint.y, 5);
    });
  });

  it('does not apply parent 3d-parallax to a child Quad without opt-in', () => {
    const fixture = createSceneFixture();
    const parent = new QuadObject(fixture.game, 'parent-floor');
    parent.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ];
    parent.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(parent);

    const child = new QuadObject(fixture.game, 'child-quad');
    child.spatial = { parentNodeId: parent.name, relation: 'in' };
    child.vertices[0] = { x: 25, y: 25, p: 1 };
    fixture.scene.addEntity(child);

    ThreeDParallaxSystem.update(parent, { type: '3d-parallax' });

    expect(child.vertices[0].p).toBe(1);
    expect((child as any).__surfaceParallaxVertexBindings).toBeUndefined();
  });
});
