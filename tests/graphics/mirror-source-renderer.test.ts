import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { MirrorSourceRenderer } from '../../src/graphics/MirrorSourceRenderer';
import type { MirrorDrawCommand } from '../../src/graphics/MirrorCommands';
import type { VisualValues } from '../../src/systems/VisualModTypes';
import { drawProjectedSprite } from '../../src/graphics/ProjectedSprite';

vi.mock('../../src/graphics/ProjectedSprite', () => ({ drawProjectedSprite: vi.fn(() => true) }));

class FakeContext {
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = 'source-over';
  filter = 'none';
  fillStyle: string | CanvasGradient | CanvasPattern = '#000';
  matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  calls: Array<{
    name: string;
    args: unknown[];
    alpha: number;
    composite: GlobalCompositeOperation;
    filter: string;
    transform: typeof this.matrix;
  }> = [];
  private states: Array<{
    alpha: number;
    composite: GlobalCompositeOperation;
    filter: string;
    transform: typeof this.matrix;
  }> = [];
  canvas: HTMLCanvasElement;

  constructor(width = 100, height = 80) {
    this.canvas = { width, height } as HTMLCanvasElement;
  }
  save() {
    this.states.push({
      alpha: this.globalAlpha,
      composite: this.globalCompositeOperation,
      filter: this.filter,
      transform: { ...this.matrix },
    });
  }
  restore() {
    const state = this.states.pop();
    if (state) {
      this.globalAlpha = state.alpha;
      this.globalCompositeOperation = state.composite;
      this.filter = state.filter;
      this.matrix = state.transform;
    }
  }
  getTransform() {
    return { ...this.matrix } as DOMMatrix;
  }
  setTransform(a: number | DOMMatrix, b?: number, c?: number, d?: number, e?: number, f?: number) {
    this.matrix =
      typeof a === 'number'
        ? { a, b: b!, c: c!, d: d!, e: e!, f: f! }
        : { a: a.a, b: a.b, c: a.c, d: a.d, e: a.e, f: a.f };
  }
  transform(a: number, b: number, c: number, d: number, e: number, f: number) {
    this.record('transform', [a, b, c, d, e, f]);
  }
  clearRect(...args: number[]) {
    this.record('clearRect', args);
  }
  beginPath() {
    this.record('beginPath', []);
  }
  moveTo(...args: number[]) {
    this.record('moveTo', args);
  }
  lineTo(...args: number[]) {
    this.record('lineTo', args);
  }
  closePath() {
    this.record('closePath', []);
  }
  clip() {
    this.record('clip', []);
  }
  fill() {
    this.record('fill', []);
  }
  drawImage(...args: unknown[]) {
    this.record('drawImage', args);
  }
  private record(name: string, args: unknown[]) {
    this.calls.push({
      name,
      args,
      alpha: this.globalAlpha,
      composite: this.globalCompositeOperation,
      filter: this.filter,
      transform: { ...this.matrix },
    });
  }
}

function fakeCanvasFactory() {
  const context = new FakeContext();
  const canvas = {
    width: 100,
    height: 80,
    getContext: () => context as unknown as CanvasRenderingContext2D,
  } as unknown as HTMLCanvasElement;
  return { canvas, context };
}
function entity(name: string): Entity {
  return Object.assign(Object.create(Entity.prototype), {
    name,
    visible: true,
    disabled: false,
    components: [],
    type: 'Static',
    runtimeOpacity: null,
    opacity: 1,
    blur: 0,
    brightness: 1,
    saturation: 1,
    contrast: 1,
    hueShift: 0,
    blendMode: 'source-over',
    filled: true,
    color: '#f00',
    flipX: false,
    flipY: false,
    image: { complete: true, naturalWidth: 8, naturalHeight: 8 } as HTMLImageElement,
  }) as Entity;
}
function command(source: Entity, x: number, distanceOpacity = 1): MirrorDrawCommand {
  return {
    source,
    distanceOpacity,
    depth: 1,
    layer: 0,
    corners: [
      { screen: { x, y: 10 }, point: { x: 0, y: 0, z: 1 }, p: 1 },
      { screen: { x: x + 5, y: 10 }, point: { x: 1, y: 0, z: 1 }, p: 1 },
      { screen: { x: x + 5, y: 15 }, point: { x: 1, y: 1, z: 1 }, p: 1 },
      { screen: { x, y: 15 }, point: { x: 0, y: 1, z: 1 }, p: 1 },
    ],
  };
}
const visual = (opacity: number): VisualValues => ({
  opacity,
  blur: 2,
  brightness: 1.2,
  saturation: 0.8,
  contrast: 1,
  hueShift: 5,
});
const drawSprite = vi.mocked(drawProjectedSprite);

beforeEach(() => drawSprite.mockClear());

describe('MirrorSourceRenderer', () => {
  it('multiplies per-source distance fade by resolved source opacity once', () => {
    const scratch = fakeCanvasFactory();
    const renderer = new MirrorSourceRenderer(() => scratch.canvas);
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    const source = entity('source');

    renderer.render(target, [command(source, 20, 0.4)], new Map([[source, visual(0.5)]]));

    const blit = (target as unknown as FakeContext).calls.find(({ name }) => name === 'drawImage');
    expect(blit?.alpha).toBeCloseTo(0.2);
  });

  it('groups sprite mesh into a crop-sized reusable canvas, then applies source effects once per command', () => {
    const scratch = fakeCanvasFactory();
    const renderer = new MirrorSourceRenderer(() => scratch.canvas);
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    (target as unknown as FakeContext).matrix = { a: 2, b: 0, c: 0, d: 2, e: -30, f: -40 };
    const first = entity('first');
    first.blendMode = 'multiply';
    const second = entity('second');
    second.blendMode = 'screen';
    const visuals = new Map([
      [first, visual(0.5)],
      [second, visual(0.25)],
    ]);

    renderer.render(target, [command(first, 20), command(second, 40)], visuals);

    expect(scratch.canvas.width).toBe(100);
    expect(scratch.canvas.height).toBe(80);
    expect(scratch.context.calls.filter(({ name }) => name === 'clearRect')).toHaveLength(2);
    expect(scratch.context.calls.filter(({ name }) => name === 'clip')).toHaveLength(2);
    expect(drawSprite).toHaveBeenCalledTimes(2);
    const firstSprite = drawSprite.mock.calls[0][0];
    expect(firstSprite.corners[0]).toEqual({ x: 20, y: 10 });
    expect(scratch.context.calls.find(({ name }) => name === 'moveTo')?.transform).toMatchObject({
      a: 2,
      d: 2,
      e: -30,
      f: -40,
    });

    const blits = (target as unknown as FakeContext).calls.filter(
      ({ name }) => name === 'drawImage'
    );
    expect(blits).toHaveLength(2);
    expect(
      blits.map(({ alpha, composite, filter, transform }) => ({
        alpha,
        composite,
        filter,
        transform,
      }))
    ).toEqual([
      {
        alpha: 0.5,
        composite: 'multiply',
        filter: 'blur(4px) brightness(1.2) saturate(0.8) hue-rotate(5deg)',
        transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
      },
      {
        alpha: 0.25,
        composite: 'screen',
        filter: 'blur(4px) brightness(1.2) saturate(0.8) hue-rotate(5deg)',
        transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
      },
    ]);
    expect((target as unknown as FakeContext).matrix).toMatchObject({
      a: 2,
      d: 2,
      e: -30,
      f: -40,
    });
  });

  it('renders Quad through its existing alternate pass with neutral internal effects', () => {
    const scratch = fakeCanvasFactory();
    const renderer = new MirrorSourceRenderer(() => scratch.canvas);
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    const quad = Object.assign(Object.create(QuadObject.prototype), {
      ...entity('quad'),
      render: vi.fn(),
    }) as unknown as QuadObject;
    renderer.render(target, [command(quad, 7)], new Map([[quad, visual(0.6)]]));
    expect(quad.render).toHaveBeenCalledTimes(1);
    const options = quad.render.mock.calls[0][1]!;
    expect(options).toMatchObject({
      skipViewportCulling: true,
      skipFilters: true,
      opacity: 1,
      blendMode: 'source-over',
    });
    expect(options.screenVertices?.[0]).toEqual({ x: 7, y: 10 });
    expect(options.visualMods).toMatchObject({
      opacity: 1,
      blur: 0,
      brightness: 1,
      saturation: 1,
      contrast: 1,
      hueShift: 0,
    });
  });

  it('bakes clipped Quad material through the existing renderer and draws a finite UV mesh', () => {
    const scratch = fakeCanvasFactory();
    const material = fakeCanvasFactory();
    const createCanvas = vi
      .fn()
      .mockReturnValueOnce(scratch.canvas)
      .mockReturnValueOnce(material.canvas);
    const renderer = new MirrorSourceRenderer(createCanvas);
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    const quad = Object.assign(Object.create(QuadObject.prototype), {
      ...entity('clipped-quad'),
      textureMode: 'tile',
      tileScaleX: 0.5,
      tileScaleY: 0.75,
      textureOffsetX: 3,
      textureOffsetY: 4,
      textureRotation: 90,
      isGrid: true,
      checkerboard: true,
      render: vi.fn(),
    }) as unknown as QuadObject;
    const clipped: MirrorDrawCommand = {
      ...command(quad, 4),
      clippedMesh: [
        { screen: { x: 4, y: 10 }, u: 0, v: 0, depth: 10 },
        { screen: { x: 20, y: 10 }, u: 1, v: 0, depth: 10 },
        { screen: { x: 18, y: 18 }, u: 1, v: 1, depth: 10 },
        { screen: { x: 4, y: 18 }, u: 0, v: 1, depth: 10 },
      ],
    };
    renderer.render(target, [clipped], new Map([[quad, visual(0.6)]]));
    expect(quad.render).toHaveBeenCalledTimes(1);
    expect(quad.render.mock.calls[0][1]).toMatchObject({
      skipFilters: true,
      opacity: 1,
      blendMode: 'source-over',
      visualMods: {
        opacity: 1,
        blur: 0,
        brightness: 1,
        saturation: 1,
        contrast: 1,
        hueShift: 0,
      },
    });
    expect(quad.render.mock.calls[0][1]?.screenVertices).toEqual([
      { x: 0, y: 0 },
      { x: 8, y: 0 },
      { x: 8, y: 8 },
      { x: 0, y: 8 },
    ]);
    expect(scratch.context.calls.filter(({ name }) => name === 'drawImage')).toHaveLength(2);
    expect(material.context.calls.filter(({ name }) => name === 'clearRect')).toHaveLength(1);
    expect(
      (target as unknown as FakeContext).calls.filter(({ name }) => name === 'drawImage')
    ).toMatchObject([{ alpha: 0.6, composite: 'source-over' }]);
  });

  it('subdivides clipped meshes when reflected depth varies', () => {
    const scratch = fakeCanvasFactory();
    const material = fakeCanvasFactory();
    const renderer = new MirrorSourceRenderer(
      vi.fn().mockReturnValueOnce(scratch.canvas).mockReturnValueOnce(material.canvas)
    );
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    const quad = Object.assign(Object.create(QuadObject.prototype), {
      ...entity('perspective-clipped-quad'),
      render: vi.fn(),
    }) as unknown as QuadObject;
    const clipped: MirrorDrawCommand = {
      ...command(quad, 2),
      clippedMesh: [
        { screen: { x: 2, y: 10 }, u: 0, v: 0, depth: 10 },
        { screen: { x: 22, y: 10 }, u: 1, v: 0, depth: 80 },
        { screen: { x: 18, y: 30 }, u: 1, v: 1, depth: 80 },
        { screen: { x: 2, y: 30 }, u: 0, v: 1, depth: 10 },
      ],
    };
    renderer.render(target, [clipped], new Map());
    const draws = scratch.context.calls.filter(({ name }) => name === 'drawImage');
    expect(draws.length).toBeGreaterThan(2);
    expect(draws.every(({ args }) => args[0] === material.canvas)).toBe(true);
  });
  it('keeps every clipped fan section when extreme depth differences exhaust the mesh budget', () => {
    const scratch = fakeCanvasFactory();
    const material = fakeCanvasFactory();
    const renderer = new MirrorSourceRenderer(
      vi.fn().mockReturnValueOnce(scratch.canvas).mockReturnValueOnce(material.canvas)
    );
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    const quad = Object.assign(Object.create(QuadObject.prototype), {
      ...entity('budget-clipped-quad'),
      render: vi.fn(),
    }) as unknown as QuadObject;
    const clipped: MirrorDrawCommand = {
      ...command(quad, 0),
      clippedMesh: [
        { screen: { x: 0, y: 0 }, u: 0, v: 0, depth: 1 },
        { screen: { x: 10, y: 0 }, u: 0.25, v: 0, depth: 10000 },
        { screen: { x: 20, y: 10 }, u: 0.5, v: 0.5, depth: 10000 },
        { screen: { x: 30, y: 20 }, u: 0.75, v: 1, depth: 1 },
        { screen: { x: 40, y: 20 }, u: 1, v: 1, depth: 1 },
      ],
    };

    renderer.render(target, [clipped], new Map());

    const triangles = scratch.context.calls.filter(({ name }) => name === 'drawImage');
    expect(triangles.length).toBeGreaterThan(3);
    expect(triangles.length).toBeLessThanOrEqual(2048);
    expect(
      scratch.context.calls.some(({ name, args }) => name === 'lineTo' && Number(args[0]) > 35)
    ).toBe(true);
  });
  it('uses the read-only current animation frame and falls back to polygon fill without an image', () => {
    const scratch = fakeCanvasFactory();
    const crop = fakeCanvasFactory();
    const createCanvas = vi.fn().mockReturnValueOnce(scratch.canvas).mockReturnValue(crop.canvas);
    const renderer = new MirrorSourceRenderer(createCanvas);
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    const sprite = entity('animated');
    const getCurrentFrame = vi.fn(() => ({ x: 1, y: 2, w: 3, h: 4 }));
    sprite.animator = { getCurrentFrame } as any;
    renderer.render(target, [command(sprite, 2)], new Map());
    expect(getCurrentFrame).toHaveBeenCalledTimes(1);
    expect(drawSprite.mock.calls.at(-1)?.[0]).toMatchObject({
      image: crop.canvas,
      frame: { x: 0, y: 0, w: 3, h: 4 },
    });
    renderer.render(target, [command(sprite, 2)], new Map());
    expect(crop.context.calls.filter(({ name }) => name === 'drawImage')).toHaveLength(1);
    expect(createCanvas).toHaveBeenCalledTimes(2);

    const filled = entity('filled');
    filled.image = null;
    const before = scratch.context.calls.filter(({ name }) => name === 'fill').length;
    renderer.render(target, [command(filled, 3)], new Map());
    expect(scratch.context.calls.filter(({ name }) => name === 'fill')).toHaveLength(before + 1);
  });

  it('reflects a live canvas in preference to the static sprite', () => {
    const scratch = fakeCanvasFactory();
    const renderer = new MirrorSourceRenderer(() => scratch.canvas);
    const target = new FakeContext() as unknown as CanvasRenderingContext2D;
    const source = entity('dynamic');
    const canvas = { width: 23, height: 17 } as HTMLCanvasElement;
    source.dynamicCanvasSource = canvas;
    renderer.render(target, [command(source, 2)], new Map());
    (canvas as HTMLCanvasElement & { revision?: number }).revision = 2;
    renderer.render(target, [command(source, 2)], new Map());
    expect(drawSprite).toHaveBeenCalledTimes(2);
    expect(drawSprite.mock.calls.at(-1)?.[0]).toMatchObject({
      image: canvas,
      frame: { x: 0, y: 0, w: 23, h: 17 },
    });
  });
});
