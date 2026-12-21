import { describe, expect, it, vi } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { MirrorRenderer } from '../../src/graphics/MirrorRenderer';
import type { MirrorDrawCommand } from '../../src/graphics/MirrorCommands';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import type { VisualValues } from '../../src/systems/VisualModTypes';
import { createSceneFixture } from '../fixtures/sceneFactory';

class TestContext {
  readonly canvas: HTMLCanvasElement;
  onDrawImage?: () => void;
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = 'source-over';
  filter = 'none';
  transform = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  readonly calls: Array<{
    name: string;
    args: unknown[];
    alpha: number;
    blend: string;
    filter: string;
  }> = [];
  private readonly state: Array<{
    alpha: number;
    blend: GlobalCompositeOperation;
    filter: string;
    transform: typeof this.transform;
  }> = [];

  constructor(width: number, height: number) {
    this.canvas = { width, height } as HTMLCanvasElement;
  }

  save() {
    this.state.push({
      alpha: this.globalAlpha,
      blend: this.globalCompositeOperation,
      filter: this.filter,
      transform: { ...this.transform },
    });
  }

  restore() {
    const state = this.state.pop();
    if (!state) return;
    this.globalAlpha = state.alpha;
    this.globalCompositeOperation = state.blend;
    this.filter = state.filter;
    this.transform = state.transform;
  }

  setTransform(a: number, b: number, c: number, d: number, e: number, f: number) {
    this.transform = { a, b, c, d, e, f };
  }

  getTransform() {
    return { ...this.transform } as DOMMatrix;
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

  clearRect(...args: number[]) {
    this.record('clearRect', args);
  }

  drawImage(...args: unknown[]) {
    this.record('drawImage', args);
    this.onDrawImage?.();
  }

  private record(name: string, args: unknown[]) {
    this.calls.push({
      name,
      args,
      alpha: this.globalAlpha,
      blend: this.globalCompositeOperation,
      filter: this.filter,
    });
  }
}

function createTarget() {
  const context = new TestContext(0, 0);
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => context as unknown as CanvasRenderingContext2D),
  } as unknown as HTMLCanvasElement;
  Object.defineProperty(context, 'canvas', { value: canvas });
  return { canvas, context };
}

function createMirrorFixture() {
  const fixture = createSceneFixture();
  fixture.scene.camera.x = 12;
  fixture.scene.camera.y = 8;
  fixture.scene.camera.zoom = 1.25;
  const host = new QuadObject(fixture.game, 'mirror-host');
  host.vertices = [
    { x: -40, y: -30, p: 1 },
    { x: 40, y: -30, p: 1 },
    { x: 40, y: 30, p: 1 },
    { x: -40, y: 30, p: 1 },
  ];
  const component: MirrorComponent = {
    type: 'Mirror',
    viewport: { kind: 'linked', targetName: host.name },
    vertexMap: [0, 1, 2, 3],
    heightOffset: 0,
    reflectActors: true,
    reflectStatics: true,
    reflectQuads: true,
    renderScale: 1.5,
    updateMode: 'everyFrame',
  };
  host.components = [component];
  fixture.scene.addEntity(host);
  return { ...fixture, host, component };
}

describe('MirrorRenderer', () => {
  it('draws neutral base, source, overlay, then one bounded composite without mutation', () => {
    const { scene, host, component } = createMirrorFixture();
    host.blendMode = 'screen';
    const resolvedHost: VisualValues = {
      opacity: 0.4,
      blur: 2,
      brightness: 1.2,
      saturation: 0.8,
      contrast: 1.1,
      hueShift: 5,
    };
    const visuals = new Map([[host, resolvedHost]]);
    const events: string[] = [];
    const sourceRenderer = {
      render: vi.fn(
        (
          _target: CanvasRenderingContext2D,
          _commands: readonly MirrorDrawCommand[],
          passedVisuals: ReadonlyMap<any, any>
        ) => {
          events.push('source');
          expect(passedVisuals).toBe(visuals);
        }
      ),
    };
    const backing = createTarget();
    const createCanvas = vi.fn(() => backing.canvas);
    const renderer = new MirrorRenderer({ createCanvas, sourceRenderer });
    const main = new TestContext(640, 480);
    main.onDrawImage = () => events.push('composite');
    const hostRender = vi.spyOn(host, 'render').mockImplementation((_ctx, options) => {
      events.push(options?.pass ?? 'default');
    });
    const before = JSON.stringify({ host: host.toJSON(), camera: scene.camera });

    expect(
      renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component, visuals)
    ).toBe(true);
    expect(
      renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component, visuals)
    ).toBe(true);

    expect(events).toEqual([
      'base',
      'source',
      'overlay',
      'composite',
      'base',
      'source',
      'overlay',
      'composite',
    ]);
    expect(hostRender).toHaveBeenCalledTimes(4);
    expect(hostRender.mock.calls[0][1]).toMatchObject({
      pass: 'base',
      skipViewportCulling: true,
      skipFilters: true,
      opacity: 1,
      blendMode: 'source-over',
    });
    expect(hostRender.mock.calls[1][1]).toMatchObject({ pass: 'overlay' });
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    expect(createCanvas).toHaveBeenCalledTimes(1);
    expect(backing.canvas.width).toBeLessThan(main.canvas.width);
    expect(backing.canvas.height).toBeLessThan(main.canvas.height);
    expect(backing.canvas.width).toBe(150);
    expect(backing.canvas.height).toBe(113);

    expect(main.calls.filter(({ name }) => name === 'drawImage')).toHaveLength(2);
    const composite = main.calls.find(({ name }) => name === 'drawImage')!;
    expect(composite.args.slice(1)).toEqual([0, 0, 150, 112.5, 255, 192.5, 100, 75]);
    expect(composite.alpha).toBe(0.4);
    expect(composite.blend).toBe('screen');
    expect(composite.filter).toBe(
      'blur(2.5px) brightness(1.2) saturate(0.8) contrast(1.1) hue-rotate(5deg)'
    );
    expect(JSON.stringify({ host: host.toJSON(), camera: scene.camera })).toBe(before);

    expect(renderer.release(host)).toBe(true);
    expect(renderer.release(host)).toBe(false);
    expect(
      renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component, visuals)
    ).toBe(true);
    expect(createCanvas).toHaveBeenCalledTimes(2);
    expect(main.calls.filter(({ name }) => name === 'drawImage')).toHaveLength(3);
  });

  it('returns false without drawing when input geometry or canvas allocation is unavailable', () => {
    const { scene, host, component } = createMirrorFixture();
    const main = new TestContext(640, 480);
    const sourceRenderer = { render: vi.fn() };
    const unavailable = new MirrorRenderer({ createCanvas: () => null, sourceRenderer });
    expect(
      unavailable.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)
    ).toBe(false);
    expect(main.calls).toEqual([]);
    expect(sourceRenderer.render).not.toHaveBeenCalled();

    const throwingAllocation = new MirrorRenderer({
      createCanvas: () => {
        throw new Error('allocation failed');
      },
      sourceRenderer,
    });
    expect(
      throwingAllocation.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)
    ).toBe(false);
    expect(main.calls).toEqual([]);

    const invalidComponent = {
      ...component,
      viewport: { kind: 'manual', vertices: [] },
    } as unknown as MirrorComponent;
    const originalComponents = host.components;
    host.components = [invalidComponent];
    const shouldNotAllocate = vi.fn(() => {
      throw new Error('allocation must not happen for invalid geometry');
    });
    const noCanvas = new MirrorRenderer({
      createCanvas: shouldNotAllocate,
      sourceRenderer,
    });
    expect(
      noCanvas.draw(main as unknown as CanvasRenderingContext2D, scene, host, invalidComponent)
    ).toBe(false);
    expect(main.calls).toEqual([]);
    expect(shouldNotAllocate).not.toHaveBeenCalled();
    host.components = originalComponents;

    vi.stubGlobal('document', undefined);
    try {
      const noDocument = new MirrorRenderer({ sourceRenderer });
      expect(
        noDocument.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)
      ).toBe(false);
      expect(main.calls).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('caches unchanged onChange frames and reports per-host render diagnostics', () => {
    const { scene, host, component } = createMirrorFixture();
    component.updateMode = 'onChange';
    const sourceRenderer = { render: vi.fn() };
    const backing = createTarget();
    const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
    const main = new TestContext(640, 480);
    const ctx = main as unknown as CanvasRenderingContext2D;
    vi.spyOn(host, 'render').mockImplementation(() => undefined);

    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(1);
    expect(renderer.getDiagnostics(host)).toMatchObject({
      updates: 1,
      cacheSkips: 1,
      targetPixels: 150 * 113,
    });

    host.x += 1;
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    expect(renderer.getDiagnostics(host)?.updates).toBe(2);
    expect(renderer.release(host)).toBe(true);
    expect(renderer.getDiagnostics(host)).toBeNull();
  });

  it('forces redraw for dynamic canvas inputs in onChange mode', () => {
    const { scene, host, component } = createMirrorFixture();
    component.updateMode = 'onChange';
    const dynamicSource = new QuadObject(host.game, 'dynamic-source');
    dynamicSource.getDynamicCanvasSource = vi.fn(
      () => ({ width: 4, height: 4 }) as HTMLCanvasElement
    );
    scene.addEntity(dynamicSource);
    const sourceRenderer = { render: vi.fn() };
    const backing = createTarget();
    const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
    const main = new TestContext(640, 480);
    const ctx = main as unknown as CanvasRenderingContext2D;
    vi.spyOn(host, 'render').mockImplementation(() => undefined);
    renderer.draw(ctx, scene, host, component);
    renderer.draw(ctx, scene, host, component);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    expect(renderer.getDiagnostics(host)?.cacheSkips).toBe(0);
  });

  it.each(['fps30', 'fps15'] as const)(
    'throttles stationary %s frames but redraws immediately after a camera change',
    (updateMode) => {
      const { scene, host, component } = createMirrorFixture();
      component.updateMode = updateMode;
      const sourceRenderer = { render: vi.fn() };
      const backing = createTarget();
      const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
      const ctx = new TestContext(640, 480) as unknown as CanvasRenderingContext2D;
      vi.spyOn(host, 'render').mockImplementation(() => undefined);
      let now = 0;
      vi.spyOn(performance, 'now').mockImplementation(() => now);

      expect(renderer.draw(ctx, scene, host, component)).toBe(true);
      now = 1;
      expect(renderer.draw(ctx, scene, host, component)).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledTimes(1);
      expect(renderer.getDiagnostics(host)?.cacheSkips).toBe(1);

      scene.camera.x += 1;
      now = 2;
      expect(renderer.draw(ctx, scene, host, component)).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
      component.reflectionScale = 1.5;
      now = 3;
      expect(renderer.draw(ctx, scene, host, component)).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledTimes(3);
      expect(renderer.getDiagnostics(host)?.updates).toBe(3);
    }
  );
});
