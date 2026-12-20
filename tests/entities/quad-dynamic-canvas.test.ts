import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuadObject, type QuadVertex } from '../../src/entities/QuadObject';
import * as textureRaster from '../../src/graphics/QuadTextureRaster';
import { createSceneFixture } from '../fixtures/sceneFactory';

function createContext(drawImage = vi.fn()) {
  return {
    canvas: { width: 640, height: 480 },
    filter: 'none',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    transform: vi.fn(),
    setTransform: vi.fn(),
    drawImage,
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })),
    fill: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

function setupQuad(vertices: QuadVertex[], source: HTMLCanvasElement) {
  const { game, scene } = createSceneFixture();
  const quad = new QuadObject(game, 'dynamic-texture');
  quad.vertices = vertices;
  quad.dynamicCanvasSource = source;
  scene.addEntity(quad);
  return { quad, ctx: createContext() };
}

const shapes = [
  {
    name: 'rectangular',
    vertices: [
      { x: 0, y: 0, p: 1 },
      { x: 100, y: 0, p: 1 },
      { x: 100, y: 100, p: 1 },
      { x: 0, y: 100, p: 1 },
    ],
  },
  {
    name: 'trapezoidal',
    vertices: [
      { x: 0, y: 0, p: 1 },
      { x: 100, y: 0, p: 1 },
      { x: 80, y: 100, p: 1 },
      { x: 20, y: 100, p: 1 },
    ],
  },
] satisfies Array<{ name: string; vertices: QuadVertex[] }>;

describe('QuadObject dynamic canvas source', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(shapes)('renders each changing $name canvas live and clips it', ({ vertices }) => {
    const source = { width: 8, height: 8, revision: 1 } as HTMLCanvasElement & {
      revision: number;
    };
    const { quad, ctx } = setupQuad(vertices, source);
    const drawImage = vi.spyOn(ctx, 'drawImage').mockImplementation((image) => {
      if (image === source) renderedRevisions.push(source.revision);
    });
    const renderedRevisions: number[] = [];
    const raster = vi.spyOn(textureRaster, 'rasterizeQuadTexture');

    quad.render(ctx);
    const firstRenderCount = renderedRevisions.length;
    const firstClipCount = vi.mocked(ctx.clip).mock.calls.length;
    source.revision = 2;
    quad.render(ctx);

    expect(firstRenderCount).toBeGreaterThan(0);
    expect(renderedRevisions.length).toBeGreaterThan(firstRenderCount);
    expect(renderedRevisions.slice(0, firstRenderCount).every((revision) => revision === 1)).toBe(
      true
    );
    expect(renderedRevisions.slice(firstRenderCount).every((revision) => revision === 2)).toBe(
      true
    );
    expect(firstClipCount).toBeGreaterThan(0);
    expect(vi.mocked(ctx.clip).mock.calls.length).toBeGreaterThan(firstClipCount);
    expect(raster).not.toHaveBeenCalled();
    drawImage.mockRestore();
  });

  it('refreshes the reusable shifted texture canvas for each source update', () => {
    const source = { width: 8, height: 8, revision: 1 } as HTMLCanvasElement & {
      revision: number;
    };
    const events: string[] = [];
    const scratchContext = {
      imageSmoothingEnabled: true,
      clearRect: vi.fn(() => events.push('clear')),
      drawImage: vi.fn((image: CanvasImageSource) => {
        if (image === source) events.push(`draw:${source.revision}`);
      }),
    };
    const scratchCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => scratchContext),
    } as unknown as HTMLCanvasElement;
    const createElement = vi.fn(() => scratchCanvas);
    vi.stubGlobal('document', { createElement });

    const { quad, ctx } = setupQuad(
      [
        { x: 0, y: 0, p: 1 },
        { x: 100, y: 0, p: 1 },
        { x: 80, y: 100, p: 1 },
        { x: 20, y: 100, p: 1 },
      ],
      source
    );
    quad.textureOffsetX = 1;

    quad.render(ctx);
    source.revision = 2;
    quad.render(ctx);

    expect(createElement).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['clear', 'draw:1', 'draw:1', 'clear', 'draw:2', 'draw:2']);
  });
});
