import { describe, expect, it } from 'vitest';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import {
  getMirrorViewportReferenceWarning,
  resolveMirrorOpticalPlane,
  resolveMirrorViewport,
} from '../../src/graphics/MirrorViewport';
import { getSignedDistanceToPlane } from '../../src/utils/MirrorMath';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import { projectCanvasParallaxPoint } from '../../src/utils/Parallax';
import { createSceneFixture } from '../fixtures/sceneFactory';

const view = { center: { x: 320, y: 180 }, camera: { x: 12, y: -7 }, zoom: 1.5 };

function mirror(viewport: MirrorComponent['viewport'], heightOffset = 0): MirrorComponent {
  return {
    type: 'Mirror',
    viewport,
    vertexMap: [0, 1, 2, 3],
    heightOffset,
    reflectActors: true,
    reflectStatics: true,
    reflectQuads: true,
    renderScale: 1,
    updateMode: 'everyFrame',
  };
}

describe('Mirror viewport resolution', () => {
  it('resolves all four viewport edge planes and a linked Quad optical plane', () => {
    const { game, scene } = createSceneFixture();
    scene.camera.x = view.camera.x;
    scene.camera.y = view.camera.y;
    scene.camera.zoom = view.zoom;
    const quad = new QuadObject(game, 'support');
    quad.perspective = false;
    quad.vertices = [
      { x: 20, y: 30, p: 1 },
      { x: 120, y: 30, p: 1 },
      { x: 120, y: 130, p: 1 },
      { x: 20, y: 130, p: 1 },
    ];
    scene.addEntity(quad);
    const host = new Entity(game, 'host');
    const aperture = [
      { x: 0, y: 0, z: 10 },
      { x: 4, y: 0, z: 10 },
      { x: 4, y: 0, z: 14 },
      { x: 0, y: 0, z: 14 },
    ].map((point) => ({ point, screen: { x: 0, y: 0 }, p: 1 }));
    for (const edge of [0, 1, 2, 3] as const) {
      expect(
        resolveMirrorOpticalPlane(
          {
            ...mirror({
              kind: 'manual',
              vertices: [
                { x: 20, y: 30, p: 1 },
                { x: 120, y: 30, p: 1 },
                { x: 120, y: 130, p: 1 },
                { x: 20, y: 130, p: 1 },
              ],
            }),
            opticalPlane: { kind: 'viewportEdge', edge },
          },
          host,
          aperture,
          scene,
          view
        )?.plane
      ).toBeTruthy();
    }
    expect(
      resolveMirrorOpticalPlane(
        {
          ...mirror({
            kind: 'manual',
            vertices: [
              { x: 20, y: 30, p: 1 },
              { x: 120, y: 30, p: 1 },
              { x: 120, y: 130, p: 1 },
              { x: 20, y: 130, p: 1 },
            ],
          }),
          opticalPlane: { kind: 'linkedQuad', targetName: 'support' },
        },
        host,
        aperture,
        scene,
        view
      )?.plane
    ).toBeTruthy();
    expect(
      resolveMirrorOpticalPlane(
        {
          ...mirror({
            kind: 'manual',
            vertices: [
              { x: 20, y: 30, p: 1 },
              { x: 120, y: 30, p: 1 },
              { x: 120, y: 130, p: 1 },
              { x: 20, y: 130, p: 1 },
            ],
          }),
          opticalPlane: { kind: 'linkedQuad', targetName: 'missing' },
        },
        host,
        aperture,
        scene,
        view
      )
    ).toBeNull();
  });

  it('builds viewport-edge optical planes from the configured viewport, not the host aperture', () => {
    const { scene, addEntity } = createSceneFixture();
    const host = addEntity('host');
    const component = {
      ...mirror({
        kind: 'manual',
        vertices: [
          { x: 20, y: 30, p: 1 },
          { x: 120, y: 30, p: 1 },
          { x: 120, y: 130, p: 1 },
          { x: 20, y: 130, p: 1 },
        ],
      }),
      opticalPlane: { kind: 'viewportEdge', edge: 0 } as const,
    };
    const aperture = [
      { x: -40, y: -30, z: 300 },
      { x: 40, y: -30, z: 300 },
      { x: 40, y: 30, z: 300 },
      { x: -40, y: 30, z: 300 },
    ].map((point) => ({ point, screen: { x: 0, y: 0 }, p: 1 }));
    const result = resolveMirrorOpticalPlane(component, host, aperture, scene, view);
    const viewport = resolveMirrorViewport(component, scene, view)!;
    expect(result).not.toBeNull();
    expect(getSignedDistanceToPlane(viewport[0].point, result!.plane)).toBeCloseTo(0);
    expect(getSignedDistanceToPlane(viewport[1].point, result!.plane)).toBeCloseTo(0);
    expect(Math.abs(getSignedDistanceToPlane(aperture[0].point, result!.plane)!)).toBeGreaterThan(
      1
    );
  });

  it('resolves four authored manual vertices into actual screen and pseudo-space geometry', () => {
    const { scene } = createSceneFixture();
    const authored = [
      { x: 40, y: 50, p: 0.5 },
      { x: 140, y: 50, p: 1 },
      { x: 140, y: 150, p: 2 },
      { x: 40, y: 150, p: 1 },
    ];
    const corners = resolveMirrorViewport(
      mirror({ kind: 'manual', vertices: authored }),
      scene,
      view
    );

    expect(corners).toHaveLength(4);
    expect(corners!.map(({ screen }) => screen)).toEqual([
      { x: 371, y: 260.25 },
      { x: 512, y: 265.5 },
      { x: 494, y: 426 },
      { x: 362, y: 415.5 },
    ]);
    for (const corner of corners!) {
      expect(projectCanvasParallaxPoint(corner.point, view.center, view.zoom)).toEqual(
        corner.screen
      );
    }
  });

  it('links to Quad and disabled Static geometry without changing either source', () => {
    const { game, scene, addEntity } = createSceneFixture();
    scene.camera.x = view.camera.x;
    scene.camera.y = view.camera.y;
    scene.camera.zoom = view.zoom;
    const disabledHelper = addEntity('mirror helper');
    disabledHelper.customName = 'Mirror Helper';
    disabledHelper.disabled = true;
    disabledHelper.x = 90;
    disabledHelper.y = 130;
    disabledHelper.width = 30;
    disabledHelper.height = 20;

    const quad = new QuadObject(game, 'surface');
    quad.vertices = [
      { x: 20, y: 30, p: 1 },
      { x: 120, y: 35, p: 0.8 },
      { x: 110, y: 110, p: 0.9 },
      { x: 25, y: 105, p: 1.1 },
    ];
    quad.perspective = false;
    scene.addEntity(quad);

    const staticBefore = {
      x: disabledHelper.x,
      y: disabledHelper.y,
      disabled: disabledHelper.disabled,
    };
    const quadBefore = JSON.stringify(quad.vertices);
    const linkedStatic = resolveMirrorViewport(
      mirror({ kind: 'linked', targetName: 'MIRROR HELPER' }),
      scene,
      view
    );
    const linkedQuad = resolveMirrorViewport(
      mirror({ kind: 'linked', targetName: 'surface' }),
      scene,
      view
    );

    expect(linkedStatic?.map(({ screen }) => screen)).toEqual([
      { x: 414.5, y: 355.5 },
      { x: 459.5, y: 355.5 },
      { x: 459.5, y: 385.5 },
      { x: 414.5, y: 385.5 },
    ]);
    expect(linkedQuad?.map(({ screen }) => screen)).toHaveLength(4);
    expect(linkedQuad?.map(({ screen }) => screen)).toEqual(
      quad.getProjectedVisualVertices()!.map(({ x, y }) => ({
        x: view.center.x + view.zoom * (x - view.camera.x * quad.parallax),
        y: view.center.y + view.zoom * (y - view.camera.y * quad.parallax),
      }))
    );
    expect({ x: disabledHelper.x, y: disabledHelper.y, disabled: disabledHelper.disabled }).toEqual(
      staticBefore
    );
    expect(JSON.stringify(quad.vertices)).toBe(quadBefore);
  });

  it('resolves a vertex binding to a Static draw corner', () => {
    const { scene, addEntity } = createSceneFixture();
    const source = addEntity('static source');
    source.x = 100;
    source.y = 90;
    source.width = 40;
    source.height = 20;
    const corners = resolveMirrorViewport(
      mirror({
        kind: 'manual',
        vertices: [
          { x: 0, y: 0, p: 1, binding: { type: 'vertex', targetName: source.name, index: 0 } },
          { x: 50, y: 0, p: 1 },
          { x: 50, y: 50, p: 1 },
          { x: 0, y: 50, p: 1 },
        ],
      }),
      scene,
      view
    );

    expect(corners).toHaveLength(4);
    expect(corners![0].screen).toEqual({
      x: view.center.x + view.zoom * (80 - view.camera.x),
      y: view.center.y + view.zoom * (70 - view.camera.y),
    });
  });

  it('allows Static vertex bindings but rejects Static grid bindings', () => {
    const { scene, addEntity } = createSceneFixture();
    const source = addEntity('static source');
    const manual = (type: 'vertex' | 'grid') =>
      mirror({
        kind: 'manual',
        vertices: [
          {
            x: 0,
            y: 0,
            p: 1,
            binding:
              type === 'vertex'
                ? { type, targetName: source.name, index: 0 }
                : { type, targetName: source.name, gridU: 0.5, gridV: 0.5 },
          },
          { x: 50, y: 0, p: 1 },
          { x: 50, y: 50, p: 1 },
          { x: 0, y: 50, p: 1 },
        ],
      });

    expect(getMirrorViewportReferenceWarning(manual('vertex'), scene)).toBeNull();
    expect(getMirrorViewportReferenceWarning(manual('grid'), scene)).toBe(
      'Mirror viewport target is invalid.'
    );
  });

  it('rejects linked Quads with dangling or cyclic vertex chains without throwing', () => {
    const { game, scene } = createSceneFixture();
    scene.camera.x = view.camera.x;
    scene.camera.y = view.camera.y;
    scene.camera.zoom = view.zoom;
    const first = new QuadObject(game, 'first');
    const second = new QuadObject(game, 'second');
    first.vertices[0].binding = { targetName: 'missing quad', type: 'vertex', index: 0 };
    scene.addEntity(first);
    scene.addEntity(second);

    expect(() =>
      resolveMirrorViewport(mirror({ kind: 'linked', targetName: 'first' }), scene, view)
    ).not.toThrow();
    expect(
      resolveMirrorViewport(mirror({ kind: 'linked', targetName: 'first' }), scene, view)
    ).toBeNull();

    first.vertices[0].binding = { targetName: 'second', type: 'vertex', index: 0 };
    second.vertices[0].binding = { targetName: 'first', type: 'vertex', index: 0 };
    expect(() =>
      resolveMirrorViewport(mirror({ kind: 'linked', targetName: 'first' }), scene, view)
    ).not.toThrow();
    expect(
      resolveMirrorViewport(mirror({ kind: 'linked', targetName: 'first' }), scene, view)
    ).toBeNull();
  });

  it('applies heightOffset once to a bound vertex, and not to authored free vertices', () => {
    const { scene, addEntity } = createSceneFixture();
    const target = addEntity('anchor');
    target.x = 100;
    target.y = 100;
    target.width = 40;
    target.height = 20;
    const corners = resolveMirrorViewport(
      mirror(
        {
          kind: 'manual',
          vertices: [
            { x: 10, y: 20, p: 1 },
            { x: 0, y: 0, p: 1, binding: { type: 'vertex', targetName: 'anchor', index: 0 } },
            { x: 30, y: 20, p: 1 },
            { x: 10, y: 40, p: 1 },
          ],
        },
        15
      ),
      scene,
      view
    );

    expect(corners).toHaveLength(4);
    expect(corners![0].point.y).toBeCloseTo(20 - view.camera.y);
    const originalTopLeft = { x: 80, y: 80 };
    const boundBase = {
      x:
        (view.center.x + view.zoom * (originalTopLeft.x - view.camera.x) - view.center.x) /
        view.zoom,
      y:
        (view.center.y + view.zoom * (originalTopLeft.y - view.camera.y) - view.center.y) /
        view.zoom,
    };
    expect(corners![1].point.x).toBeCloseTo(boundBase.x);
    expect(corners![1].point.y).toBeCloseTo(boundBase.y + 15);
    expect(corners![1].screen).toEqual(
      projectCanvasParallaxPoint(corners![1].point, view.center, view.zoom)
    );
  });

  it('resolves Quad grid bindings from projected grid geometry and applies bound offsets once', () => {
    const { game, scene } = createSceneFixture();
    scene.camera.x = view.camera.x;
    scene.camera.y = view.camera.y;
    scene.camera.zoom = view.zoom;
    const quad = new QuadObject(game, 'grid');
    quad.perspective = false;
    quad.vertices = [
      { x: 20, y: 30, p: 1 },
      { x: 120, y: 30, p: 1 },
      { x: 120, y: 130, p: 1 },
      { x: 20, y: 130, p: 1 },
    ];
    scene.addEntity(quad);
    const before = JSON.stringify(quad.vertices);
    const corners = resolveMirrorViewport(
      mirror(
        {
          kind: 'manual',
          vertices: [
            {
              x: 0,
              y: 0,
              p: 1,
              binding: { type: 'grid', targetName: 'grid', gridU: 0.5, gridV: 0.5 },
              offset: { y: 3 },
            },
            { x: 1, y: 2, p: 1 },
            { x: 2, y: 3, p: 1 },
            { x: 3, y: 4, p: 1 },
          ],
        },
        10
      ),
      scene,
      view
    );
    const grid = quad.getGridPointAt(0.5, 0.5, true);
    const p = quad.getParallaxAtGrid(0.5, 0.5);
    const baseScreen = {
      x: view.center.x + view.zoom * (grid.x - view.camera.x * quad.parallax),
      y: view.center.y + view.zoom * (grid.y - view.camera.y * quad.parallax),
    };
    const basePointY = (baseScreen.y - view.center.y) / (view.zoom * p);

    expect(corners).toHaveLength(4);
    expect(corners![0].point.y).toBeCloseTo(basePointY + 13 / p);
    expect(corners![0].screen.y).not.toBe(baseScreen.y);
    expect(JSON.stringify(quad.vertices)).toBe(before);
  });

  it('returns null safely for invalid references, bindings, vertices, and view data', () => {
    const { scene, addEntity } = createSceneFixture();
    addEntity('ordinary');
    const malformed = [
      mirror({ kind: 'linked', targetName: 'missing' }),
      mirror({ kind: 'linked', targetName: '   ' }),
      mirror({ kind: 'manual', vertices: [] }),
      mirror({ kind: 'manual', vertices: [{ x: 0, y: 0, p: 1 }, null, {}, {}] } as any),
      mirror({ kind: 'manual', vertices: [0, 1, 2, 3].map(() => ({ x: 0, y: 0, p: NaN })) }),
      mirror({ kind: 'manual', vertices: [0, 1, 2, 3].map(() => ({ x: Infinity, y: 0, p: 1 })) }),
      mirror({
        kind: 'manual',
        vertices: [0, 1, 2, 3].map(() => ({
          x: 0,
          y: 0,
          p: 1,
          binding: { type: 'vertex', targetName: 'ordinary', index: 8 },
        })),
      }),
      mirror({
        kind: 'manual',
        vertices: [0, 1, 2, 3].map(() => ({
          x: 0,
          y: 0,
          p: 1,
          binding: { type: 'grid', targetName: 'ordinary', gridU: 2, gridV: 0.5 },
        })),
      }),
    ];
    for (const component of malformed)
      expect(() => resolveMirrorViewport(component, scene, view)).not.toThrow();
    expect(malformed.map((component) => resolveMirrorViewport(component, scene, view))).toEqual(
      malformed.map(() => null)
    );
    expect(
      resolveMirrorViewport(
        mirror({ kind: 'manual', vertices: [0, 1, 2, 3].map(() => ({ x: 1, y: 2, p: 0 })) }),
        scene,
        view
      )
    ).toBeNull();
  });
});
