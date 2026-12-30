import { describe, expect, it, vi } from 'vitest';

import { QuadObject } from '../../src/entities/QuadObject';
import { Entity } from '../../src/entities/Entity';
import { Box3DObject, createBox3DSurfaceAnchor } from '../../src/entities/Box3DObject';
import {
  compareEntitiesForRender,
  getEntityRenderSortY,
  SceneRenderer,
} from '../../src/graphics/SceneRenderer';
import { createSceneFixture } from '../fixtures/sceneFactory';
import * as staticImages from '../../src/graphics/staticImageCache';
import { MirrorRenderer } from '../../src/graphics/MirrorRenderer';
import { MirrorSourceRenderer } from '../../src/graphics/MirrorSourceRenderer';

function createMockContext(canvas = { width: 800, height: 600 }) {
  return {
    canvas,
    filter: 'none',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    lineDashOffset: 0,
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    shadowBlur: 0,
    shadowColor: 'rgba(0, 0, 0, 0)',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    setLineDash: vi.fn(),
    getLineDash: vi.fn(() => []),
    transform: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1 })),
    fill: vi.fn(),
    fillRect: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

function addSimpleFlatQuads(
  fixture: ReturnType<typeof createSceneFixture>,
  count: number,
  prefix = 'simple'
) {
  return Array.from({ length: count }, (_, index) => {
    const quad = new QuadObject(fixture.game, `${prefix}_${index}`);
    quad.sortMode = 'ignore';
    fixture.scene.addEntity(quad);
    return quad;
  });
}

function createRetainedBitmap() {
  const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
  const context = createMockContext(canvas);
  (canvas as any).getContext = vi.fn(() => context);
  vi.stubGlobal('document', { createElement: vi.fn(() => canvas) });
  return context;
}

describe('SceneRenderer Quad depth sorting', () => {
  it('extends only the earlier opaque Quad along a coincident shared edge', () => {
    const fixture = createSceneFixture();
    const [left, right] = addSimpleFlatQuads(fixture, 2);
    left.vertices = [
      { x: 0, y: 0, p: 1 },
      { x: 40, y: 0, p: 1 },
      { x: 60, y: 40, p: 1 },
      { x: 0, y: 40, p: 1 },
    ];
    right.vertices = [
      { x: 40, y: 0, p: 1 },
      { x: 100, y: 0, p: 1 },
      { x: 100, y: 40, p: 1 },
      { x: 60, y: 40, p: 1 },
    ];
    const drawLeft = vi.spyOn(left, 'render');
    const drawRight = vi.spyOn(right, 'render');
    const renderer = new SceneRenderer(fixture.game);
    const ctx = createMockContext();
    renderer.render(ctx, fixture.scene);
    expect(drawLeft).toHaveBeenLastCalledWith(ctx, expect.objectContaining({ sharedEdgeMask: 2 }));
    expect(drawRight).toHaveBeenLastCalledWith(
      ctx,
      expect.objectContaining({ sharedEdgeMask: undefined })
    );
    right.opacity = 0.5;
    renderer.render(ctx, fixture.scene);
    expect(drawLeft).toHaveBeenLastCalledWith(
      ctx,
      expect.objectContaining({ sharedEdgeMask: undefined })
    );
  });

  it.each([
    ['readback-optimized', { willReadFrequently: true }],
    ['wide-gamut', { colorSpace: 'display-p3' }],
  ])('draws directly with a %s target context', (_label, attributes) => {
    const fixture = createSceneFixture();
    addSimpleFlatQuads(fixture, 32);
    const target = createMockContext();
    (target as any).getContextAttributes = () => attributes;
    createRetainedBitmap();
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      renderer.render(target, fixture.scene);
      expect(target.fill).toHaveBeenCalledTimes(64);
      expect(target.drawImage).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('retains a verified textured Quad and invalidates when its frame or image changes', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'textured');
    const first = {} as HTMLImageElement;
    const second = {} as HTMLImageElement;
    const frame = { x: 0, y: 0, w: 16, h: 16 };
    quad.spriteName = 'sprite';
    quad.image = first;
    quad.animator = { getCurrentFrame: () => frame } as any;
    fixture.scene.addEntity(quad);
    const draw = vi.spyOn(quad, 'render').mockImplementation(() => {});
    const token = vi
      .spyOn(staticImages, 'getStaticImageCacheToken')
      .mockImplementation((image) => (image === first ? 1 : 2));
    const target = createMockContext();
    const bitmap = createRetainedBitmap();
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      renderer.render(target, fixture.scene);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(bitmap.imageSmoothingEnabled).toBe(false);
      frame.x = 16;
      renderer.render(target, fixture.scene);
      quad.image = second;
      renderer.render(target, fixture.scene);
      quad.flipX = !quad.flipX;
      renderer.render(target, fixture.scene);
      target.imageSmoothingEnabled = true;
      renderer.render(target, fixture.scene);
      expect(bitmap.imageSmoothingEnabled).toBe(true);
      expect(draw).toHaveBeenCalledTimes(5);
      expect(target.drawImage).toHaveBeenCalledTimes(6);
    } finally {
      token.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('draws an unverified texture normally on every frame', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'unverified');
    quad.spriteName = 'sprite';
    quad.image = {} as HTMLImageElement;
    quad.animator = { getCurrentFrame: () => ({ x: 0, y: 0, w: 1, h: 1 }) } as any;
    fixture.scene.addEntity(quad);
    const draw = vi.spyOn(quad, 'render').mockImplementation(() => {});
    const token = vi.spyOn(staticImages, 'getStaticImageCacheToken').mockReturnValue(null);
    const target = createMockContext();
    createRetainedBitmap();
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      renderer.render(target, fixture.scene);
      expect(draw).toHaveBeenCalledTimes(2);
      expect(target.drawImage).not.toHaveBeenCalled();
    } finally {
      token.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('draws a changing dynamic Canvas source each frame without retaining it and keeps its sprite fallback', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'dynamic_texture');
    const sprite = { complete: true, naturalWidth: 16 } as HTMLImageElement;
    const frame = { x: 0, y: 0, w: 16, h: 16 };
    const canvas = Object.assign(
      { width: 16, height: 16 },
      { revision: 1 }
    ) as HTMLCanvasElement & {
      revision: number;
    };
    quad.spriteName = 'sprite';
    quad.image = sprite;
    quad.animator = { getCurrentFrame: () => frame } as any;
    quad.dynamicCanvasSource = canvas;
    quad.affineTexture = true;
    fixture.scene.addEntity(quad);

    const target = createMockContext();
    const bitmap = createMockContext();
    const bitmapCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => bitmap),
    } as unknown as HTMLCanvasElement;
    const createElement = vi.fn(() => bitmapCanvas);
    vi.stubGlobal('document', { createElement });
    const token = vi.spyOn(staticImages, 'getStaticImageCacheToken').mockReturnValue(1);
    const dynamicRevisions: number[] = [];
    const drawImage = vi.fn((source: any) => {
      if (source === canvas) dynamicRevisions.push(source.revision);
    });
    target.drawImage = drawImage as unknown as CanvasRenderingContext2D['drawImage'];

    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      canvas.revision++;
      renderer.render(target, fixture.scene);

      expect(dynamicRevisions).toEqual([1, 2]);
      expect(createElement).not.toHaveBeenCalled();
      expect(bitmap.drawImage).not.toHaveBeenCalled();

      quad.dynamicCanvasSource = null;
      token.mockReturnValue(null);
      renderer.render(target, fixture.scene);
      expect(drawImage.mock.calls.some(([source]) => source === sprite)).toBe(true);
    } finally {
      token.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('reuses a bitmap for unchanged Box3D fragments', () => {
    const fixture = createSceneFixture();
    const box = new Box3DObject(fixture.game, 'box');
    const faces = Array.from({ length: 6 }, (_, index) => {
      const face = new QuadObject(fixture.game, `box_face_${index}`);
      face.box3dFaceIndex = index;
      face.spatial = { parentNodeId: box.name, relation: 'in' };
      return face;
    });
    fixture.scene.addEntity(box as any);
    faces.forEach((face) => fixture.scene.addEntity(face));

    const target = createMockContext();
    const back = createMockContext();
    const front = createMockContext();
    const canvases = [
      { width: 0, height: 0, getContext: vi.fn(() => back) },
      { width: 0, height: 0, getContext: vi.fn(() => front) },
    ] as unknown as HTMLCanvasElement[];
    vi.stubGlobal('document', { createElement: vi.fn(() => canvases.shift()) });
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      renderer.render(target, fixture.scene);
      expect(back.fill).toHaveBeenCalledTimes(6);
      expect(front.fill).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('caches a stable BSP split for a surface-bound Entity', () => {
    const fixture = createSceneFixture();
    const box = new Box3DObject(fixture.game, 'box');
    const faces = Array.from({ length: 6 }, (_, index) => {
      const face = new QuadObject(fixture.game, `box_face_${index}`);
      face.box3dFaceIndex = index;
      face.spatial = { parentNodeId: box.name, relation: 'in' };
      return face;
    });
    fixture.scene.addEntity(box as any);
    faces.forEach((face) => fixture.scene.addEntity(face));
    box.syncFaces(fixture.scene);
    const prop = new Entity(fixture.game, 0, 0, 20, 20, 'prop');
    fixture.scene.addEntity(prop);
    (prop as any).__box3dSurfaceAnchor = createBox3DSurfaceAnchor(
      fixture.scene,
      faces[2],
      prop,
      0.5,
      0.5
    );

    const target = createMockContext();
    const back = createMockContext();
    const front = createMockContext();
    const canvases = Array.from(
      { length: 6 },
      (_, index) =>
        ({
          width: 0,
          height: 0,
          getContext: vi.fn(() => (index % 2 ? front : back)),
        }) as HTMLCanvasElement
    );
    vi.stubGlobal('document', { createElement: vi.fn(() => canvases.shift()) });
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      const cachedStaticDraws =
        (back.fill as any).mock.calls.length + (front.fill as any).mock.calls.length;
      const liveEntityDraws = (target.fillRect as any).mock.calls.length;
      renderer.render(target, fixture.scene);
      expect(cachedStaticDraws).toBeGreaterThan(0);
      expect((back.fill as any).mock.calls.length + (front.fill as any).mock.calls.length).toBe(
        cachedStaticDraws
      );
      expect((target.fillRect as any).mock.calls.length).toBe(liveEntityDraws * 2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('batches consecutive compatible blurred screen Quads into one final composite', () => {
    const fixture = createSceneFixture();
    const first = new QuadObject(fixture.game, 'first');
    const second = new QuadObject(fixture.game, 'second');
    for (const quad of [first, second]) {
      quad.blur = 2;
      quad.opacity = 0.95;
      quad.blendMode = 'screen';
      quad.isGrid = false;
      fixture.scene.addEntity(quad);
    }

    const target = createMockContext();
    const layer = createMockContext();
    const batchCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => layer),
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal('document', { createElement: vi.fn(() => batchCanvas) });
    try {
      new SceneRenderer(fixture.game).render(target, fixture.scene);

      expect(layer.fill).toHaveBeenCalledTimes(2);
      expect(target.drawImage).toHaveBeenCalledTimes(1);
      expect(target.filter).toBe('blur(2px)');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('renders enabled Mirror Quads directly while a disabled Mirror keeps the cache path', () => {
    const fixture = createSceneFixture();
    const mirrorCandidate = new QuadObject(fixture.game, 'mirror-retained-candidate');
    mirrorCandidate.isGrid = true;
    mirrorCandidate.gridLinesX = 1;
    mirrorCandidate.gridLinesY = 1;
    mirrorCandidate.components.push({ type: 'Mirror', enabled: true } as any);

    const blurredMirrorCandidate = new QuadObject(fixture.game, 'mirror-blur-candidate');
    blurredMirrorCandidate.isGrid = true;
    blurredMirrorCandidate.gridLinesX = 1;
    blurredMirrorCandidate.gridLinesY = 1;
    blurredMirrorCandidate.blur = 2;
    blurredMirrorCandidate.blendMode = 'screen';
    blurredMirrorCandidate.components.push({ type: 'Mirror', enabled: true } as any);

    const disabledMirrorControl = new QuadObject(fixture.game, 'disabled-mirror-control');
    disabledMirrorControl.isGrid = true;
    disabledMirrorControl.gridLinesX = 1;
    disabledMirrorControl.gridLinesY = 1;
    disabledMirrorControl.components.push({ type: 'Mirror', enabled: false } as any);
    fixture.scene.addEntity(mirrorCandidate);
    fixture.scene.addEntity(blurredMirrorCandidate);
    fixture.scene.addEntity(disabledMirrorControl);

    // The enabled components are enough to require live rendering before a dynamic source exists.
    expect(mirrorCandidate.dynamicCanvasSource).toBeNull();
    expect(blurredMirrorCandidate.dynamicCanvasSource).toBeNull();
    const renderMirror = vi.spyOn(mirrorCandidate, 'render').mockImplementation(() => {});
    const renderBlurredMirror = vi
      .spyOn(blurredMirrorCandidate, 'render')
      .mockImplementation(() => {});
    const renderControl = vi.spyOn(disabledMirrorControl, 'render').mockImplementation(() => {});

    const target = createMockContext();
    const bitmap = createMockContext();
    const bitmapCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => bitmap),
    } as unknown as HTMLCanvasElement;
    const createElement = vi.fn(() => bitmapCanvas);
    vi.stubGlobal('document', { createElement });
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      renderer.render(target, fixture.scene);

      expect(renderMirror).toHaveBeenCalledTimes(2);
      expect(renderBlurredMirror).toHaveBeenCalledTimes(2);
      // The disabled component still takes the existing retained bitmap path.
      expect(renderControl).toHaveBeenCalledTimes(1);
      expect(createElement).toHaveBeenCalledTimes(1);
      // Only the disabled control composites a retained bitmap on both frames.
      expect(target.drawImage).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('retains a bitmap for an unchanged run of 32 simple flat Quads', () => {
    const fixture = createSceneFixture();
    for (let index = 0; index < 32; index++) {
      const quad = new QuadObject(fixture.game, `simple_${index}`);
      quad.isGrid = true;
      quad.gridLinesX = 0;
      quad.gridLinesY = 0;
      quad.sortMode = 'ignore';
      fixture.scene.addEntity(quad);
    }

    const target = createMockContext();
    const bitmapCanvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const bitmap = createMockContext(bitmapCanvas);
    (bitmapCanvas as any).getContext = vi.fn(() => bitmap);
    vi.stubGlobal('document', { createElement: vi.fn(() => bitmapCanvas) });
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      renderer.render(target, fixture.scene);

      expect(bitmap.fill).toHaveBeenCalledTimes(32);
      expect(bitmap.stroke).toHaveBeenCalledTimes(32);
      expect(target.drawImage).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('invalidates a retained Quad bitmap when camera, vertex, or color changes', () => {
    const fixture = createSceneFixture();
    const quads = Array.from({ length: 32 }, (_, index) => {
      const quad = new QuadObject(fixture.game, `simple_${index}`);
      quad.isGrid = true;
      quad.gridLinesX = 0;
      quad.gridLinesY = 0;
      quad.sortMode = 'ignore';
      fixture.scene.addEntity(quad);
      return quad;
    });

    const target = createMockContext();
    const bitmapCanvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const bitmap = createMockContext(bitmapCanvas);
    (bitmapCanvas as any).getContext = vi.fn(() => bitmap);
    vi.stubGlobal('document', { createElement: vi.fn(() => bitmapCanvas) });
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      fixture.scene.camera.x++;
      renderer.render(target, fixture.scene);
      quads[0].vertices[0].x++;
      renderer.render(target, fixture.scene);
      quads[1].color = '#123456';
      renderer.render(target, fixture.scene);

      expect(bitmap.fill).toHaveBeenCalledTimes(32 * 4);
      expect(target.drawImage).toHaveBeenCalledTimes(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ['non-grid fills', (quad: QuadObject) => (quad.isGrid = false)],
    [
      'Retro Grids with lines',
      (quad: QuadObject) => {
        quad.isGrid = true;
        quad.gridLinesX = 2;
        quad.gridLinesY = 2;
      },
    ],
  ])('retains a bitmap for unchanged flat Quad %s', (_label, configure) => {
    const fixture = createSceneFixture();
    const quads = addSimpleFlatQuads(fixture, 32);
    quads.forEach(configure);

    const target = createMockContext();
    const bitmap = createRetainedBitmap();
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      const cachedDraws = (bitmap.fill as any).mock.calls.length;
      renderer.render(target, fixture.scene);

      expect(cachedDraws).toBeGreaterThan(0);
      expect((bitmap.fill as any).mock.calls.length).toBe(cachedDraws);
      expect(target.drawImage).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('invalidates a checkerboard bitmap when its second color changes', () => {
    const fixture = createSceneFixture();
    const quads = addSimpleFlatQuads(fixture, 32);
    quads.forEach((quad) => {
      quad.isGrid = true;
      quad.checkerboard = true;
      quad.gridLinesX = 2;
      quad.gridLinesY = 2;
    });

    const target = createMockContext();
    const bitmap = createRetainedBitmap();
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      const initialRenders = (bitmap.fill as any).mock.calls.length;
      renderer.render(target, fixture.scene);
      expect((bitmap.fill as any).mock.calls.length).toBe(initialRenders);

      quads[0].secondColor = '#123456';
      renderer.render(target, fixture.scene);

      expect((bitmap.fill as any).mock.calls.length).toBeGreaterThan(initialRenders);
      expect(target.drawImage).toHaveBeenCalledTimes(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('invalidates retained bitmaps when opacity or effective Visual Mods change', () => {
    const fixture = createSceneFixture();
    const quads = addSimpleFlatQuads(fixture, 32);
    quads.forEach((quad) => (quad.opacity = 0.8));
    fixture.scene.components.push({ type: 'VisualMod', modifiers: { brightness: 20 } } as any);

    const target = createMockContext();
    const bitmap = createRetainedBitmap();
    try {
      const renderer = new SceneRenderer(fixture.game);
      renderer.render(target, fixture.scene);
      let renderedFills = (bitmap.fill as any).mock.calls.length;
      renderer.render(target, fixture.scene);
      expect((bitmap.fill as any).mock.calls.length).toBe(renderedFills);

      quads[0].opacity = 0.5;
      renderer.render(target, fixture.scene);
      expect((bitmap.fill as any).mock.calls.length).toBeGreaterThan(renderedFills);
      renderedFills = (bitmap.fill as any).mock.calls.length;

      (fixture.scene.components[0] as any).modifiers.brightness = 35;
      renderer.render(target, fixture.scene);
      expect((bitmap.fill as any).mock.calls.length).toBeGreaterThan(renderedFills);
      expect(target.drawImage).toHaveBeenCalledTimes(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('falls back to direct drawing for backdrop-dependent Quad composites', () => {
    const fixture = createSceneFixture();
    const quads = addSimpleFlatQuads(fixture, 32);
    quads.forEach((quad) => (quad.blendMode = 'multiply'));

    const target = createMockContext();
    const createElement = vi.fn();
    vi.stubGlobal('document', { createElement });
    try {
      new SceneRenderer(fixture.game).render(target, fixture.scene);

      expect(createElement).not.toHaveBeenCalled();
      expect(target.fill).toHaveBeenCalledTimes(32);
      expect(target.drawImage).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('preserves interleaved object order around separately retained Quad runs', () => {
    const fixture = createSceneFixture();
    const before = addSimpleFlatQuads(fixture, 32);
    before.forEach((quad) => {
      quad.isGrid = true;
      quad.gridLinesX = 0;
      quad.gridLinesY = 0;
    });
    const separator = new Entity(fixture.game, 0, 0, 10, 10, 'separator');
    separator.depthSortMode = 'manual';
    fixture.scene.addEntity(separator);
    const after = addSimpleFlatQuads(fixture, 32, 'after');
    after.forEach((quad) => {
      quad.isGrid = true;
      quad.gridLinesX = 0;
      quad.gridLinesY = 0;
    });

    const target = createMockContext();
    const bitmap = createRetainedBitmap();
    try {
      new SceneRenderer(fixture.game).render(target, fixture.scene);

      expect((bitmap.fill as any).mock.calls.length).toBe(before.length * 2);
      expect(target.drawImage).toHaveBeenCalledTimes(2);
      expect(target.fillRect).toHaveBeenCalledTimes(1);
      expect(target.drawImage.mock.invocationCallOrder[0]).toBeLessThan(
        target.fillRect.mock.invocationCallOrder[0]
      );
      expect(target.fillRect.mock.invocationCallOrder[0]).toBeLessThan(
        target.drawImage.mock.invocationCallOrder[1]
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not cache simple Quad runs interrupted by a non-Quad object', () => {
    const fixture = createSceneFixture();
    for (let index = 0; index < 16; index++) {
      const quad = new QuadObject(fixture.game, `before_${index}`);
      quad.isGrid = true;
      quad.gridLinesX = 0;
      quad.gridLinesY = 0;
      quad.sortMode = 'ignore';
      fixture.scene.addEntity(quad);
    }
    const separator = new Entity(fixture.game, 0, 0, 10, 10, 'separator');
    separator.depthSortMode = 'manual';
    fixture.scene.addEntity(separator);
    for (let index = 0; index < 16; index++) {
      const quad = new QuadObject(fixture.game, `after_${index}`);
      quad.isGrid = true;
      quad.gridLinesX = 0;
      quad.gridLinesY = 0;
      quad.sortMode = 'ignore';
      fixture.scene.addEntity(quad);
    }

    const target = createMockContext();
    const createElement = vi.fn();
    vi.stubGlobal('document', { createElement });
    try {
      new SceneRenderer(fixture.game).render(target, fixture.scene);

      expect(createElement).not.toHaveBeenCalled();
      expect(target.fill).toHaveBeenCalledTimes(32);
      expect(target.stroke).toHaveBeenCalledTimes(32);
      expect(target.drawImage).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('applies effective Visual Mod opacity and filters to a regular Quad render', () => {
    const fixture = createSceneFixture();
    const source = new QuadObject(fixture.game, 'visual_mod_source');
    source.components.push({
      type: 'VisualMod',
      modifiers: { opacity: -40, brightness: 50 },
    } as any);
    const targetQuad = new QuadObject(fixture.game, 'visual_mod_target');
    fixture.scene.addEntity(source);
    fixture.scene.addEntity(targetQuad);

    const target = createMockContext();
    new SceneRenderer(fixture.game).render(target, fixture.scene);

    expect(target.globalAlpha).toBeCloseTo(0.6);
    expect(target.filter).toContain('brightness(1.5)');
    expect(targetQuad.opacity).toBe(1);
    expect(targetQuad.brightness).toBe(1);
  });

  it('uses effective Visual Mod blur and opacity for compatible Quad batching', () => {
    const fixture = createSceneFixture();
    const source = new QuadObject(fixture.game, 'visual_mod_source');
    source.components.push({ type: 'VisualMod', modifiers: { blur: 2, opacity: -5 } } as any);
    const quads = [new QuadObject(fixture.game, 'first'), new QuadObject(fixture.game, 'second')];
    fixture.scene.addEntity(source);
    for (const quad of quads) {
      quad.blendMode = 'screen';
      quad.isGrid = false;
      fixture.scene.addEntity(quad);
    }

    const target = createMockContext();
    const layer = createMockContext();
    const batchCanvas = { width: 0, height: 0, getContext: vi.fn(() => layer) } as any;
    vi.stubGlobal('document', { createElement: vi.fn(() => batchCanvas) });
    try {
      new SceneRenderer(fixture.game).render(target, fixture.scene);

      expect(layer.fill).toHaveBeenCalledTimes(2);
      expect(target.drawImage).toHaveBeenCalledTimes(1);
      expect(target.globalAlpha).toBeCloseTo(0.95);
      expect(target.filter).toBe('blur(2px)');
      expect(quads.every((quad) => quad.blur === 0 && quad.opacity === 1)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not batch blurred screen Quads when a Visual Mod adds another filter', () => {
    const fixture = createSceneFixture();
    const source = new QuadObject(fixture.game, 'visual_mod_source');
    source.components.push({ type: 'VisualMod', modifiers: { blur: 2, saturation: 50 } } as any);
    const first = new QuadObject(fixture.game, 'first');
    const second = new QuadObject(fixture.game, 'second');
    for (const quad of [source, first, second]) {
      quad.blendMode = 'screen';
      quad.isGrid = false;
      fixture.scene.addEntity(quad);
    }

    const target = createMockContext();
    new SceneRenderer(fixture.game).render(target, fixture.scene);

    expect(target.drawImage).not.toHaveBeenCalled();
    expect(target.filter).toContain('saturate(1.5)');
  });

  it('keeps textured Quad seam compositing inside one shared blur batch', () => {
    const fixture = createSceneFixture();
    for (const name of ['first_texture', 'second_texture']) {
      const quad = new QuadObject(fixture.game, name);
      quad.blur = 2;
      quad.opacity = 0.95;
      quad.blendMode = 'screen';
      quad.spriteName = `${name}.json`;
      quad.image = { complete: true } as HTMLImageElement;
      quad.animator = { getCurrentFrame: () => ({ x: 0, y: 0, w: 16, h: 16 }) } as any;
      fixture.scene.addEntity(quad);
    }

    const target = createMockContext();
    const batch = createMockContext();
    const textureLayer = createMockContext();
    const batchCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => batch),
    } as unknown as HTMLCanvasElement;
    const textureCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => textureLayer),
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal('document', {
      createElement: vi.fn().mockReturnValueOnce(batchCanvas).mockReturnValue(textureCanvas),
    });
    try {
      new SceneRenderer(fixture.game).render(target, fixture.scene);

      expect(textureLayer.drawImage).toHaveBeenCalledTimes(2);
      expect(batch.drawImage).toHaveBeenCalledTimes(2);
      expect(target.drawImage).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('defaults Entity sorting to rendered Y and can sort an Entity by parallax', () => {
    const fixture = createSceneFixture();
    const far = fixture.addEntity('far');
    far.layer = 0;
    far.parallax = 0.4;
    far.y = 900;

    const near = fixture.addEntity('near');
    near.layer = 0;
    near.parallax = 0.8;
    near.y = -900;

    expect(compareEntitiesForRender(far, near, fixture.scene.camera)).toBeGreaterThan(0);
    far.depthSortMode = 'parallax';
    expect(compareEntitiesForRender(far, near, fixture.scene.camera)).toBeLessThan(0);
  });

  it('keeps same-Layer Entity scene order when either uses manual sorting', () => {
    const fixture = createSceneFixture();
    const manual = fixture.addEntity('manual');
    const byY = fixture.addEntity('by_y');
    manual.layer = byY.layer = 0;
    manual.y = 900;
    byY.y = -900;
    manual.depthSortMode = 'manual';

    expect(compareEntitiesForRender(manual, byY, fixture.scene.camera)).toBe(0);
  });

  it('orders same-layer objects around the selected Quad depth anchor using its rendered parallax', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.y = 200;

    const quad = new QuadObject(fixture.game, 'depth_quad');
    quad.layer = 0;
    quad.parallax = 0.5;
    quad.sortMode = 'v3';
    quad.vertices[3] = { x: 0, y: 200, p: 1 };

    const behind = fixture.addEntity('behind');
    behind.layer = 0;
    behind.parallax = 1;
    behind.y = 250;

    const inFront = fixture.addEntity('in_front');
    inFront.layer = 0;
    inFront.parallax = 1;
    inFront.y = 350;

    // The Quad's rendered anchor is 200 - 200 * (0.5 - 1) = 300.
    expect(getEntityRenderSortY(quad, fixture.scene.camera)).toBe(300);
    expect(compareEntitiesForRender(behind, quad, fixture.scene.camera)).toBeLessThan(0);
    expect(compareEntitiesForRender(quad, inFront, fixture.scene.camera)).toBeLessThan(0);
  });

  it('keeps manual Quad order behind sorted same-layer objects', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'manual_quad');
    quad.layer = 0;
    quad.sortMode = 'ignore';
    const entity = fixture.addEntity('entity');
    entity.layer = 0;

    expect(getEntityRenderSortY(quad, fixture.scene.camera)).toBeNull();
    expect(compareEntitiesForRender(quad, entity, fixture.scene.camera)).toBeLessThan(0);
  });

  it('orders an equal-layer Quad by its global parallax when requested', () => {
    const fixture = createSceneFixture();
    const quad = new QuadObject(fixture.game, 'parallax_quad');
    quad.layer = 0;
    quad.parallax = 0.6;
    quad.sortMode = 'parallax';

    const behind = fixture.addEntity('behind');
    behind.layer = 0;
    behind.parallax = 0.4;
    behind.y = 900;

    const inFront = fixture.addEntity('in_front');
    inFront.layer = 0;
    inFront.parallax = 0.8;
    inFront.y = -900;

    expect(compareEntitiesForRender(behind, quad, fixture.scene.camera)).toBeLessThan(0);
    expect(compareEntitiesForRender(quad, inFront, fixture.scene.camera)).toBeLessThan(0);
  });
});

describe('Mirror scene integration', () => {
  it('passes a fragmented entity Mirror its Box3D fragment polygon', () => {
    const fixture = createSceneFixture();
    const surface = new QuadObject(fixture.game, 'surface');
    const host = fixture.addEntity('attached_mirror');
    host.components = [
      {
        type: 'Mirror',
        viewport: { kind: 'linked', targetName: surface.name },
        vertexMap: [0, 1, 2, 3],
        heightOffset: 0,
        reflectActors: true,
        reflectStatics: true,
        reflectQuads: true,
        renderScale: 1,
        updateMode: 'everyFrame',
      } as any,
    ];
    const projected = [
      { x: 10, y: 20 },
      { x: 40, y: 20 },
      { x: 35, y: 50 },
    ];
    const renderer = new SceneRenderer(fixture.game);
    const draw = vi.spyOn(MirrorRenderer.prototype, 'draw').mockReturnValue(true);
    try {
      (renderer as any).renderBox3DFragment(
        createMockContext(),
        { quad: surface, entity: host, projected, fragmented: true },
        fixture.scene,
        400,
        300
      );

      expect(draw.mock.calls[0][5].clipPolygon).toEqual(
        projected.map((point) => ({
          x: 400 + (point.x - fixture.scene.camera.x) * fixture.scene.camera.zoom,
          y: 300 + (point.y - fixture.scene.camera.y) * fixture.scene.camera.zoom,
        }))
      );
    } finally {
      draw.mockRestore();
    }
  });

  it('renders a Box3D Mirror face once per frame and composites each split fragment', () => {
    const fixture = createSceneFixture();
    const boxes: Box3DObject[] = [];
    const faces: QuadObject[] = [];
    for (const [name, x, rotationY] of [
      ['box_a', -25, 25],
      ['box_b', 25, -25],
    ] as const) {
      const box = new Box3DObject(fixture.game, name);
      box.x = x;
      box.rotationY = rotationY;
      boxes.push(box);
      fixture.scene.addEntity(box as any);
      for (let index = 0; index < 6; index++) {
        const face = new QuadObject(fixture.game, `${name}_face_${index}`);
        face.box3dFaceIndex = index;
        face.spatial = { parentNodeId: name, relation: 'in' };
        faces.push(face);
        fixture.scene.addEntity(face);
      }
    }
    const host = faces[0];
    host.components = [
      {
        type: 'Mirror',
        viewport: { kind: 'linked', targetName: host.name },
        vertexMap: [0, 1, 2, 3],
        heightOffset: 0,
        reflectActors: true,
        reflectStatics: true,
        reflectQuads: true,
        renderScale: 1,
        updateMode: 'everyFrame',
      } as any,
    ];
    boxes[0].syncFaces(fixture.scene);
    const prop = new Entity(fixture.game, 0, 0, 18, 18, 'attached_prop');
    (prop as any).__box3dSurfaceAnchor = createBox3DSurfaceAnchor(
      fixture.scene,
      host,
      prop,
      0.5,
      0.5
    );
    fixture.scene.addEntity(prop);
    const renderer = new SceneRenderer(fixture.game);
    const sourceRender = vi.spyOn(MirrorSourceRenderer.prototype, 'render');
    const compositeOriginal = (MirrorRenderer.prototype as any).composite;
    const composite = vi
      .spyOn(MirrorRenderer.prototype as any, 'composite')
      .mockImplementation(function (this: MirrorRenderer, ...args: any[]) {
        return compositeOriginal.apply(this, args);
      });
    const createElement = vi.fn(() => {
      const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
      const context = createMockContext(canvas);
      (canvas as any).getContext = vi.fn(() => context);
      return canvas;
    });
    vi.stubGlobal('document', { createElement });
    const renderedHostFragments: unknown[] = [];
    const renderedPropFragments: unknown[] = [];
    const renderFragmentOriginal = (renderer as any).renderBox3DFragment.bind(renderer);
    const renderFragment = vi
      .spyOn(renderer as any, 'renderBox3DFragment')
      .mockImplementation((ctx, fragment, scene, halfW, halfH, clipEntity) => {
        if (fragment.quad === host) {
          if (fragment.entity === prop) renderedPropFragments.push(fragment);
          else renderedHostFragments.push(fragment);
        }
        return renderFragmentOriginal(ctx, fragment, scene, halfW, halfH, clipEntity);
      });
    try {
      renderer.render(createMockContext(), fixture.scene);
      expect(renderedHostFragments.length).toBeGreaterThan(1);
      expect(renderedPropFragments.length).toBeGreaterThan(0);
      expect(sourceRender).toHaveBeenCalledOnce();
      expect(composite).toHaveBeenCalledTimes(renderedHostFragments.length);
      expect(composite.mock.calls.every((call) => call[7]?.length > 2)).toBe(true);
      const firstFragment = renderedHostFragments[0] as {
        projected: Array<{ x: number; y: number }>;
      };
      expect(composite.mock.calls[0][7]).toEqual(
        firstFragment.projected.map((point) => ({
          x: 400 + (point.x - fixture.scene.camera.x) * fixture.scene.camera.zoom,
          y: 300 + (point.y - fixture.scene.camera.y) * fixture.scene.camera.zoom,
        }))
      );

      boxes[0].x += 12;
      renderer.render(createMockContext(), fixture.scene);
      expect(sourceRender).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
      composite.mockRestore();
      sourceRender.mockRestore();
      renderFragment.mockRestore();
    }
  });

  it('shows the last Mirror render failure reason in the selected-host overlay', () => {
    const fixture = createSceneFixture();
    const target = new QuadObject(fixture.game, 'mirror_viewport');
    const host = new Entity(fixture.game, 0, 0, 20, 20, 'mirror_host');
    host.components = [
      {
        type: 'Mirror',
        viewport: { kind: 'linked', targetName: target.name },
        vertexMap: [0, 1, 2, 3],
        heightOffset: 0,
        reflectActors: true,
        reflectStatics: true,
        reflectQuads: true,
        renderScale: 1,
        updateMode: 'everyFrame',
      } as any,
    ];
    fixture.scene.addEntity(target);
    fixture.scene.addEntity(host);
    fixture.game.editor = { enabled: true, selectedObject: host };
    const draw = vi.spyOn(MirrorRenderer.prototype, 'draw').mockReturnValue(false);
    const diagnostics = vi.spyOn(MirrorRenderer.prototype, 'getDiagnostics').mockReturnValue({
      updates: 1,
      lastCpuMs: 0,
      candidateCount: 0,
      drawnCount: 0,
      targetPixels: 0,
      cacheSkips: 0,
      failureReason: 'target-unavailable',
    });
    const hostRender = vi.spyOn(host, 'render').mockImplementation(() => {});
    try {
      const ctx = createMockContext();
      new SceneRenderer(fixture.game).render(ctx, fixture.scene);
      expect(ctx.fillText).toHaveBeenCalledWith('Mirror render failed: target-unavailable', 8, 18);
      expect(ctx.arc).toHaveBeenCalled();
    } finally {
      hostRender.mockRestore();
      diagnostics.mockRestore();
      draw.mockRestore();
    }
  });

  it('composites at the host painter position, falls back on failure, and releases removed hosts', () => {
    const fixture = createSceneFixture();
    const host = new QuadObject(fixture.game, 'mirror');
    host.components.push({ type: 'Mirror', enabled: true } as any);
    fixture.scene.addEntity(host);
    const renderer = new SceneRenderer(fixture.game);
    const ctx = createMockContext();
    const draw = vi.spyOn(MirrorRenderer.prototype, 'draw').mockReturnValue(true);
    const release = vi.spyOn(MirrorRenderer.prototype, 'release');
    const fallback = vi.spyOn(host, 'render').mockImplementation(() => {});
    try {
      renderer.render(ctx, fixture.scene);
      expect(draw).toHaveBeenCalledOnce();
      expect(fallback).not.toHaveBeenCalled();
      draw.mockReturnValue(false);
      renderer.render(ctx, fixture.scene);
      expect(fallback).toHaveBeenCalledOnce();
      host.components = [];
      renderer.render(ctx, fixture.scene);
      expect(release).toHaveBeenCalledWith(host);
    } finally {
      draw.mockRestore();
      release.mockRestore();
      fallback.mockRestore();
    }
  });
});
