import { describe, expect, it, vi } from 'vitest';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { buildMirrorCommands } from '../../src/graphics/MirrorCommands';
import { SceneManager } from '../../src/scene/SceneManager';
import { ComponentSystem, DEFAULT_MIRROR_WET_SURFACE } from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('Scene Mirror serialization', () => {
  it('keeps old mirrors without wet surface and round-trips disabled wet settings and map refs', () => {
    expect(DEFAULT_MIRROR_WET_SURFACE).toMatchObject({
      enabled: false,
      reflectionOpacity: 0.45,
      blurX: 0,
      blurY: 6,
      distortionX: 3,
      distortionY: 1,
    });
    expect(ComponentSystem.normalizeMirrorWetSurface(null)).toEqual(DEFAULT_MIRROR_WET_SURFACE);

    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    const fixture = createSceneFixture();
    const host = new Entity(fixture.game as any, 0, 0, 10, 10, 'legacy_mirror');
    host.components = [
      {
        type: 'Mirror',
        vertexMap: [0, 1, 2, 3],
        heightOffset: 0,
        reflectActors: true,
        reflectStatics: true,
        reflectQuads: true,
        renderScale: 1,
        updateMode: 'everyFrame',
      } as any,
    ];
    const wetHost = new Entity(fixture.game as any, 0, 0, 10, 10, 'wet_mirror');
    wetHost.components = [
      {
        type: 'Mirror',
        vertexMap: [0, 1, 2, 3],
        heightOffset: 0,
        reflectActors: true,
        reflectStatics: true,
        reflectQuads: true,
        renderScale: 1,
        reflectionScale: 0.01,
        updateMode: 'everyFrame',
        invertDepthScaling: true,
        distanceFadeEnabled: true,
        maxDistancePx: 450,
        wetSurface: {
          ...DEFAULT_MIRROR_WET_SURFACE,
          enabled: false,
          wetnessMap: 'maps/asphalt.png',
          wetnessRotation: 90,
          blurY: 100,
        },
      } as any,
    ];
    fixture.scene.addEntity(host);
    fixture.scene.addEntity(wetHost);
    const manager = new SceneManager(fixture.game as any);
    (fixture.game as any).sceneManager = manager;
    const loaded = manager.dryRunInstantiateScene('mirror-wet-round-trip', fixture.scene.toJSON());
    const resaved = manager.dryRunInstantiateScene('mirror-wet-resaved', loaded.toJSON());
    expect(loaded.getObjectByName('legacy_mirror')?.components[0]).not.toHaveProperty('wetSurface');
    expect(loaded.getObjectByName('legacy_mirror')?.components[0]).not.toHaveProperty(
      'distanceFadeEnabled'
    );
    expect(resaved.getObjectByName('wet_mirror')?.components[0]).toMatchObject({
      invertDepthScaling: true,
      distanceFadeEnabled: true,
      maxDistancePx: 450,
      reflectionScale: 0.01,
      wetSurface: {
        enabled: false,
        wetnessMap: 'maps/asphalt.png',
        wetnessRotation: 90,
        blurY: 64,
      },
    });
    manager.dispose();
  });

  it('bounds invalid wet surface values and restores defaults for non-finite input', () => {
    expect(
      ComponentSystem.normalizeMirrorWetSurface({
        enabled: true,
        reflectionOpacity: 4,
        blurX: -2,
        blurY: 100,
        distortionX: Number.NaN,
        distortionY: 7,
        distortionScaleU: 0,
        wetnessScaleV: Number.POSITIVE_INFINITY,
        distortionMap: '',
        wetnessMap: ' none ',
      })
    ).toEqual({
      ...DEFAULT_MIRROR_WET_SURFACE,
      enabled: true,
      reflectionOpacity: 1,
      blurX: 0,
      blurY: 64,
      distortionY: 7,
      distortionScaleU: 0.01,
      wetnessMap: 'none',
    });
  });

  it('round-trips linked and manual bound viewports on Static and Quad hosts', () => {
    vi.spyOn(SceneManager.prototype as any, 'refreshSceneRegistry').mockResolvedValue(undefined);
    const fixture = createSceneFixture();
    const linkedTarget = new Entity(fixture.game as any, 0, 0, 10, 10, 'linked_target');
    const manualTarget = new QuadObject(fixture.game as any, 'manual_target');
    const staticHost = new Entity(fixture.game as any, 0, 0, 10, 10, 'static_host');
    const quadHost = new QuadObject(fixture.game as any, 'quad_host');
    const mirror = {
      type: 'Mirror' as const,
      vertexMap: [3, 0, 1, 2] as [number, number, number, number],
      heightOffset: 6,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 0.75,
      updateMode: 'everyFrame' as const,
    };
    staticHost.components = [
      {
        ...mirror,
        viewport: { kind: 'linked', targetName: 'linked_target' },
      },
    ];
    quadHost.components = [
      {
        ...mirror,
        viewport: {
          kind: 'manual',
          vertices: [
            {
              x: 1,
              y: 2,
              p: 0.8,
              binding: { type: 'vertex', targetName: 'manual_target', index: 2 },
            },
          ],
        },
      },
    ];
    fixture.scene.addEntity(linkedTarget);
    fixture.scene.addEntity(manualTarget);
    fixture.scene.addEntity(staticHost);
    fixture.scene.addEntity(quadHost);

    const manager = new SceneManager(fixture.game as any);
    (fixture.game as any).sceneManager = manager;
    const loaded = manager.dryRunInstantiateScene('mirror-round-trip', fixture.scene.toJSON());
    const reloaded = manager.dryRunInstantiateScene('mirror-resaved', loaded.toJSON());
    for (const scene of [loaded, reloaded]) {
      for (const name of ['static_host', 'quad_host']) {
        expect(scene.getObjectByName(name)?.components[0]).toMatchObject({
          vertexMap: [3, 0, 1, 2],
        });
      }
    }

    expect(loaded.getObjectByName('static_host')?.components[0]).toMatchObject({
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: 'linked_target' },
      heightOffset: 6,
    });
    expect(loaded.getObjectByName('quad_host')?.components[0]).toMatchObject({
      type: 'Mirror',
      viewport: {
        kind: 'manual',
        vertices: [{ binding: { type: 'vertex', targetName: 'manual_target', index: 2 } }],
      },
    });
    expect(loaded.getObjectByName('static_host')?.type).toBe('Entity');
    expect(
      buildMirrorCommands(
        loaded as any,
        loaded.getObjectByName('static_host') as Entity,
        loaded.getObjectByName('static_host')!.components[0] as any,
        { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 }
      )
    ).not.toBeNull();
    manager.dispose();
  });
});
