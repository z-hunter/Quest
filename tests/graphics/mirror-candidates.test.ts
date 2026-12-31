import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Actor } from '../../src/entities/Actor';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { selectMirrorCandidates } from '../../src/graphics/MirrorCandidates';
import type { MirrorFrameCorner, MirrorFrameView } from '../../src/graphics/MirrorFrame';
import type { MirrorViewportFrame } from '../../src/graphics/MirrorViewportGeometry';
import type { Scene } from '../../src/scene/Scene';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import type { MirrorPlane } from '../../src/utils/MirrorMath';
import { captureMirrorFrameCorners } from '../../src/graphics/MirrorFrame';

vi.mock('../../src/graphics/MirrorFrame', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/graphics/MirrorFrame')>()),
  captureMirrorFrameCorners: vi.fn(),
  alignMirrorFeet: vi.fn((_scene, _entity, corners) => corners),
}));

const view: MirrorFrameView = { center: { x: 320, y: 180 }, camera: { x: 0, y: 0 }, zoom: 1 };
const plane: MirrorPlane = { point: { x: 0, y: 0, z: 10 }, normal: { x: 0, y: 0, z: -1 } };
const viewport: MirrorViewportFrame = {
  origin: { x: 0, y: 0, z: 5 },
  axisU: { x: 1, y: 0, z: 0 },
  axisV: { x: 0, y: 1, z: 0 },
  polygon: [
    { x: -10, y: -10 },
    { x: 10, y: -10 },
    { x: 10, y: 10 },
    { x: -10, y: 10 },
  ],
};

function source(
  name: string,
  prototype: object = Entity.prototype,
  points = [
    { x: -1, y: -1, z: 5 },
    { x: 1, y: -1, z: 5 },
    { x: 1, y: 1, z: 5 },
    { x: -1, y: 1, z: 5 },
  ]
): Entity {
  const entity = Object.assign(Object.create(prototype), {
    name,
    type:
      prototype === Actor.prototype
        ? 'Actor'
        : prototype === QuadObject.prototype
          ? 'Quad'
          : 'Static',
    visible: true,
    disabled: false,
    components: [],
    corners: points.map((point) => ({
      point,
      screen: { x: 0, y: 0 },
      p: 1,
    })) as MirrorFrameCorner[],
  });
  return entity as Entity;
}
function host(flags: Partial<MirrorComponent> = {}) {
  return Object.assign(Object.create(Entity.prototype), {
    name: 'mirror',
    components: [
      { type: 'Mirror', reflectActors: true, reflectStatics: true, reflectQuads: true, ...flags },
    ],
  }) as Entity;
}
function scene(entities: Entity[]) {
  return {
    entities,
    getObjectByName: (name: string) => entities.find((entity) => entity.name === name),
  } as unknown as Scene;
}
const captured = vi.mocked(captureMirrorFrameCorners);

beforeEach(() => {
  captured.mockImplementation(
    (entity) => (entity as Entity & { corners: MirrorFrameCorner[] }).corners
  );
});

describe('selectMirrorCandidates', () => {
  it('selects eligible overlapping sources in scene order, including partial overlap and off-screen sources', () => {
    const partial = source('partial', Entity.prototype, [
      { x: 9, y: -1, z: 5 },
      { x: 11, y: -1, z: 5 },
      { x: 11, y: 1, z: 5 },
      { x: 9, y: 1, z: 5 },
    ]);
    const offscreen = source('offscreen', Entity.prototype, [
      { x: 0, y: 0, z: 5 },
      { x: 1, y: 0, z: 5 },
      { x: 1, y: 1, z: 5 },
      { x: 0, y: 1, z: 5 },
    ]);
    const results = selectMirrorCandidates(
      scene([partial, offscreen]),
      host(),
      viewport,
      plane,
      view
    );
    expect(results.map(({ source: item }) => item.name)).toEqual(['partial', 'offscreen']);
    expect(results[0].corners).toBe(partial.corners);
  });

  it('treats serialized Entity objects as static sources while keeping viewport filtering', () => {
    const chair = source('chair');
    chair.type = 'Entity';
    const outside = source('outside', Entity.prototype, [
      { x: 30, y: 0, z: 5 },
      { x: 32, y: 0, z: 5 },
      { x: 32, y: 1, z: 5 },
      { x: 30, y: 1, z: 5 },
    ]);
    outside.type = 'Entity';
    expect(
      selectMirrorCandidates(scene([chair, outside]), host(), viewport, plane, view).map(
        ({ source: item }) => item.name
      )
    ).toEqual(['chair']);
  });
  it('applies actor, static and quad filters with missing flags defaulting to true', () => {
    const actor = source('actor', Actor.prototype);
    const stat = source('static');
    const quad = source('quad', QuadObject.prototype);
    expect(
      selectMirrorCandidates(scene([actor, stat, quad]), host(), viewport, plane, view)
    ).toHaveLength(3);
    expect(
      selectMirrorCandidates(
        scene([actor, stat, quad]),
        host({ reflectActors: false, reflectQuads: false }),
        viewport,
        plane,
        view
      ).map(({ source: item }) => item.name)
    ).toEqual(['static']);
  });

  it('excludes host, disabled/hidden, Box3D-managed, Mirror and unsupported objects', () => {
    const mirrorHost = host();
    const disabled = source('disabled');
    disabled.disabled = true;
    const hidden = source('hidden');
    hidden.visible = false;
    const managed = source('managed');
    (managed as Entity & { box3dFaceIndex: number }).box3dFaceIndex = 0;
    const anotherMirror = source('mirror');
    anotherMirror.components = [{ type: 'Mirror' } as any];
    const unsupported = source('unsupported');
    unsupported.type = 'Item';
    const candidates = [
      mirrorHost,
      disabled,
      hidden,
      managed,
      anotherMirror,
      unsupported,
      source('valid'),
    ];
    expect(
      selectMirrorCandidates(scene(candidates), mirrorHost, viewport, plane, view).map(
        ({ source: item }) => item.name
      )
    ).toEqual(['valid']);
  });

  it('accepts a visible Box3D face as a Quad reflection source', () => {
    const face = source('box-face', QuadObject.prototype);
    Object.assign(face, {
      box3dFaceIndex: 3,
      box3dCameraProjected: true,
      box3dWorldVertices: [
        { x: -1, y: -1, z: 5 },
        { x: 1, y: -1, z: 5 },
        { x: 1, y: 1, z: 5 },
        { x: -1, y: 1, z: 5 },
      ],
    });
    expect(
      selectMirrorCandidates(scene([face]), host(), viewport, plane, view).map(
        ({ source: candidate }) => candidate.name
      )
    ).toEqual(['box-face']);
    (face as any).box3dHidden = true;
    expect(selectMirrorCandidates(scene([face]), host(), viewport, plane, view)).toEqual([]);
  });

  it('skips sources behind or crossing the mirror plane and sources outside the viewport', () => {
    const behind = source('behind', Entity.prototype, [
      { x: 0, y: 0, z: 12 },
      { x: 1, y: 0, z: 12 },
      { x: 1, y: 1, z: 12 },
      { x: 0, y: 1, z: 12 },
    ]);
    const crossing = source('crossing', Entity.prototype, [
      { x: 0, y: 0, z: 5 },
      { x: 1, y: 0, z: 12 },
      { x: 1, y: 1, z: 5 },
      { x: 0, y: 1, z: 5 },
    ]);
    const outside = source('outside', Entity.prototype, [
      { x: 30, y: 0, z: 5 },
      { x: 32, y: 0, z: 5 },
      { x: 32, y: 1, z: 5 },
      { x: 30, y: 1, z: 5 },
    ]);
    expect(
      selectMirrorCandidates(scene([behind, crossing, outside]), host(), viewport, plane, view)
    ).toEqual([]);
  });

  it('clips shallow Quad crossings accepted by the front-side contact tolerance', () => {
    const crossing = source('shallow crossing', QuadObject.prototype, [
      { x: -1, y: -150, z: 5 },
      { x: 1, y: -150, z: 5 },
      { x: 1, y: 150, z: 10.57385069 },
      { x: -1, y: 150, z: 9.29247228 },
    ]);

    const result = selectMirrorCandidates(scene([crossing]), host(), viewport, plane, view);

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ source: crossing, clipped: true });
    expect(result[0].corners).toHaveLength(4);
  });

  it('allows a straddling Actor when its feet anchor is strictly in front', () => {
    const actor = source('actor', Actor.prototype, [
      { x: -1, y: -1, z: 12 },
      { x: 1, y: -1, z: 12 },
      { x: 1, y: 1, z: 5 },
      { x: -1, y: 1, z: 5 },
    ]);
    expect(
      selectMirrorCandidates(scene([actor]), host(), viewport, plane, view).map(
        ({ source: item }) => item.name
      )
    ).toEqual(['actor']);
  });

  it('extends only support-bound Actor viewport overlap by a small edge-relative margin', () => {
    const support = source('floor', QuadObject.prototype);
    const actor = source('actor', Actor.prototype, [
      { x: -1, y: 10.5, z: 5 },
      { x: 1, y: 10.5, z: 5 },
      { x: 1, y: 11, z: 5 },
      { x: -1, y: 11, z: 5 },
    ]);
    actor.spatial = { relation: 'on', parentNodeId: 'floor' } as any;
    const outsideActor = source('outside actor', Actor.prototype, [
      { x: -1, y: 11.1, z: 5 },
      { x: 1, y: 11.1, z: 5 },
      { x: 1, y: 11.5, z: 5 },
      { x: -1, y: 11.5, z: 5 },
    ]);
    outsideActor.spatial = { relation: 'on', parentNodeId: 'floor' } as any;
    const stat = source('static', Entity.prototype, [
      { x: -1, y: 10.5, z: 5 },
      { x: 1, y: 10.5, z: 5 },
      { x: 1, y: 11, z: 5 },
      { x: -1, y: 11, z: 5 },
    ]);
    const distantSupport = source('distant floor', QuadObject.prototype, [
      { x: 30, y: -10, z: 5 },
      { x: 50, y: -10, z: 5 },
      { x: 50, y: 10, z: 5 },
      { x: 30, y: 10, z: 5 },
    ]);
    const unrelatedSupportActor = source('unrelated support actor', Actor.prototype, [
      { x: -1, y: 10.5, z: 5 },
      { x: 1, y: 10.5, z: 5 },
      { x: 1, y: 11, z: 5 },
      { x: -1, y: 11, z: 5 },
    ]);
    unrelatedSupportActor.spatial = { relation: 'on', parentNodeId: 'distant floor' } as any;
    const candidates = selectMirrorCandidates(
      scene([support, actor, outsideActor, stat, distantSupport, unrelatedSupportActor]),
      host(),
      viewport,
      plane,
      view
    );

    expect(candidates.map(({ source: item }) => item.name)).toContain('actor');
    expect(candidates.map(({ source: item }) => item.name)).not.toContain('outside actor');
    expect(candidates.map(({ source: item }) => item.name)).not.toContain('static');
    expect(candidates.map(({ source: item }) => item.name)).not.toContain(
      'unrelated support actor'
    );
  });
  it('keeps a floor sharing the optical plane edge while excluding coplanar support quads', () => {
    const floor = source('floor', Entity.prototype, [
      { x: 0, y: 0, z: 10 },
      { x: 1, y: 0, z: 10 },
      { x: 1, y: 1, z: 9 },
      { x: 0, y: 1, z: 9 },
    ]);
    const support = source('support', QuadObject.prototype, [
      { x: 0, y: 0, z: 10 },
      { x: 1, y: 0, z: 10 },
      { x: 1, y: 1, z: 10 },
      { x: 0, y: 1, z: 10 },
    ]);
    expect(
      selectMirrorCandidates(scene([floor, support]), host(), viewport, plane, view).map(
        ({ source: item }) => item.name
      )
    ).toEqual(['floor']);
  });
});
