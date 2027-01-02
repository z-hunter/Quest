import { describe, expect, it, vi } from 'vitest';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { Box3DObject } from '../../src/entities/Box3DObject';
import { MirrorRenderer } from '../../src/graphics/MirrorRenderer';
import { getMirrorApproachAxis } from '../../src/graphics/MirrorCommands';
import {
  captureMirrorFrameCorners,
  getMirrorFrameFocalLength,
  type MirrorFrameView,
} from '../../src/graphics/MirrorFrame';
import * as mirrorFrame from '../../src/graphics/MirrorFrame';
import {
  resolveMirrorOpticalPlane,
  resolveMirrorViewport,
} from '../../src/graphics/MirrorViewport';
import { getSignedDistanceToPlane } from '../../src/utils/MirrorMath';
import type { MirrorDrawCommand } from '../../src/graphics/MirrorCommands';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import { DEFAULT_MIRROR_WET_SURFACE } from '../../src/systems/ComponentSystem';
import type { VisualValues } from '../../src/systems/VisualModTypes';
import { createSceneFixture } from '../fixtures/sceneFactory';

class TestContext {
  readonly canvas: HTMLCanvasElement;
  onDrawImage?: () => void;
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = 'source-over';
  filter = 'none';
  imageReads = 0;
  imageWrites = 0;
  lastPixels: ImageData | null = null;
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

  createImageData(width: number, height: number) {
    return { width, height, data: new Uint8ClampedArray(width * height * 4) } as ImageData;
  }

  getImageData(_x: number, _y: number, width: number, height: number) {
    this.imageReads++;
    return this.lastPixels?.width === width && this.lastPixels.height === height
      ? this.lastPixels
      : this.createImageData(width, height);
  }

  putImageData(image: ImageData) {
    this.imageWrites++;
    this.lastPixels = image;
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
  it('filters a reflection once and reuses the cached composite on a same-frame hit', () => {
    const { scene, host, component } = createMirrorFixture();
    component.wetSurface = { ...DEFAULT_MIRROR_WET_SURFACE, enabled: true, blurX: 0, blurY: 0 };
    host.blendMode = 'multiply';
    const targets = [createTarget(), createTarget()];
    const baseCanvas = targets[0].canvas;
    const reflectionCanvas = targets[1].canvas;
    const reflectionContext = targets[1].context;
    const sourceRenderer = {
      render: vi.fn((context: CanvasRenderingContext2D) => {
        const pixels = context.createImageData(context.canvas.width, context.canvas.height);
        for (let index = 0; index < pixels.data.length; index += 4) {
          pixels.data[index] = 255;
          pixels.data[index + 3] = 255;
        }
        context.putImageData(pixels, 0, 0);
      }),
    };
    vi.spyOn(host, 'render').mockImplementation(() => undefined);
    const renderer = new MirrorRenderer({
      createCanvas: () => targets.shift()!.canvas,
      sourceRenderer,
    });
    const main = new TestContext(640, 480);

    expect(
      renderer.draw(
        main as unknown as CanvasRenderingContext2D,
        scene,
        host,
        component,
        new Map(),
        { frameId: 7 }
      )
    ).toBe(true);
    expect(
      renderer.draw(
        main as unknown as CanvasRenderingContext2D,
        scene,
        host,
        component,
        new Map(),
        { frameId: 7 }
      )
    ).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledOnce();
    expect(reflectionContext.imageReads).toBe(1);
    expect(reflectionContext.imageWrites).toBe(2);
    expect(reflectionCanvas.width).toBeGreaterThanOrEqual(baseCanvas.width);
    expect(main.calls.at(-1)?.blend).toBe('multiply');
    expect(targets).toHaveLength(0);
  });

  it('reloads an onChange reflection when a custom map becomes ready', async () => {
    const { scene, host, component } = createMirrorFixture();
    component.updateMode = 'onChange';
    component.wetSurface = {
      ...DEFAULT_MIRROR_WET_SURFACE,
      enabled: true,
      distortionMap: 'builtin',
      wetnessMap: 'public/assets/wetness.png',
    };
    const targets = [createTarget(), createTarget()];
    const sourceRenderer = { render: vi.fn() };
    vi.spyOn(host, 'render').mockImplementation(() => undefined);
    const loadImage = vi.fn().mockResolvedValue({
      naturalWidth: 1,
      naturalHeight: 1,
    } as HTMLImageElement);
    (host.game.assets as any).loadImage = loadImage;
    const renderer = new MirrorRenderer({
      createCanvas: () => targets.shift()?.canvas ?? createTarget().canvas,
      sourceRenderer,
    });
    const main = new TestContext(640, 480);

    expect(renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)).toBe(
      true
    );
    await vi.waitFor(() => expect(renderer.getMapStatus(host).wetness).toBe('ready'));
    expect(loadImage).toHaveBeenCalledWith('/assets/wetness.png');
    expect(renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)).toBe(
      true
    );
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
  });

  it('caches rejected custom map loads as built-in fallback instead of retrying each frame', async () => {
    const { scene, host, component } = createMirrorFixture();
    component.wetSurface = {
      ...DEFAULT_MIRROR_WET_SURFACE,
      enabled: true,
      distortionMap: 'assets/no-map.png',
    };
    const targets = [createTarget(), createTarget()];
    const loadImage = vi.fn().mockRejectedValue(new Error('missing map'));
    (host.game.assets as any).loadImage = loadImage;
    vi.spyOn(host, 'render').mockImplementation(() => undefined);
    const renderer = new MirrorRenderer({
      createCanvas: () => targets.shift()?.canvas ?? createTarget().canvas,
      sourceRenderer: { render: vi.fn() },
    });
    const main = new TestContext(640, 480);

    expect(renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)).toBe(
      true
    );
    await vi.waitFor(() => expect(renderer.getMapStatus(host).distortion).toBe('fallback'));
    expect(renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)).toBe(
      true
    );
    expect(loadImage).toHaveBeenCalledOnce();
  });

  it('keeps reflection compositing and overlay when wet pixel readback fails', () => {
    const { scene, host, component } = createMirrorFixture();
    component.wetSurface = { ...DEFAULT_MIRROR_WET_SURFACE, enabled: true };
    const base = createTarget();
    const reflection = createTarget();
    const targets = [base, reflection];
    vi.spyOn(reflection.context, 'getImageData').mockImplementation(() => {
      throw new Error('tainted reflection');
    });
    const order: string[] = [];
    vi.spyOn(host, 'render').mockImplementation((_ctx, options) =>
      order.push(options?.pass ?? 'default')
    );
    const sourceRenderer = { render: vi.fn(() => order.push('source')) };
    const renderer = new MirrorRenderer({
      createCanvas: () => targets.shift()!.canvas,
      sourceRenderer,
    });
    const main = new TestContext(640, 480);

    expect(renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)).toBe(
      true
    );
    expect(order).toEqual(['base', 'source', 'overlay']);
    expect(sourceRenderer.render).toHaveBeenCalledOnce();
    expect(renderer.getDiagnostics(host)?.wetSurfaceWarning).toBe('tainted reflection');
  });

  it('keeps wet guard pixels beyond the viewport for a partially offscreen host', () => {
    const { scene, host, component } = createMirrorFixture();
    host.vertices = host.vertices.map((point) => ({ ...point, x: point.x - 240 }));
    component.wetSurface = { ...DEFAULT_MIRROR_WET_SURFACE, enabled: true };
    const targets = [createTarget(), createTarget()];
    const sourceOffsets: number[] = [];
    vi.spyOn(host, 'render').mockImplementation(() => undefined);
    const renderer = new MirrorRenderer({
      createCanvas: () => targets.shift()!.canvas,
      sourceRenderer: {
        render: vi.fn((context: CanvasRenderingContext2D) => {
          sourceOffsets.push(context.getTransform().e);
        }),
      },
    });
    const main = new TestContext(640, 480);

    expect(renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)).toBe(
      true
    );
    expect(sourceOffsets[0]).toBeGreaterThan(0);
  });

  it('keeps the ordinary reflection when no separate wet reflection target is available', () => {
    const { scene, host, component } = createMirrorFixture();
    component.wetSurface = { ...DEFAULT_MIRROR_WET_SURFACE, enabled: true };
    const backing = createTarget();
    const sourceRenderer = { render: vi.fn() };
    const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
    const main = new TestContext(640, 480);
    vi.spyOn(host, 'render').mockImplementation(() => undefined);

    expect(renderer.draw(main as unknown as CanvasRenderingContext2D, scene, host, component)).toBe(
      true
    );
    expect(sourceRenderer.render).toHaveBeenCalledOnce();
    expect(renderer.getMapStatus(host)).toMatchObject({
      distortion: 'builtin',
      wetness: 'builtin',
    });
    expect(renderer.getDiagnostics(host)?.wetSurfaceWarning).toBe(
      'Separate reflection canvas is unavailable'
    );
  });

  it('passes each Box3D host focal length into its local frame and cache signature', () => {
    const fixture = createSceneFixture();
    fixture.scene.box3dPerspective = 1.5;
    fixture.scene.camera.zoom = 1.25;
    const box = new Box3DObject(fixture.game, 'box');
    const host = new QuadObject(fixture.game, 'box_face');
    host.box3dFaceIndex = 0;
    host.spatial = { parentNodeId: box.name, relation: 'in' };
    fixture.scene.addEntity(box as any);
    fixture.scene.addEntity(host);
    box.syncFaces(fixture.scene);
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'onChange',
    };
    host.components = [component];
    vi.spyOn(host, 'render').mockImplementation(() => undefined);
    const backing = createTarget();
    const sourceRenderer = { render: vi.fn() };
    const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
    const main = new TestContext(640, 480);
    const capture = vi.spyOn(mirrorFrame, 'captureMirrorFrameCorners');

    try {
      expect(
        renderer.draw(main as unknown as CanvasRenderingContext2D, fixture.scene, host, component)
      ).toBe(true);
      const boxFocal = getMirrorFrameFocalLength(host, fixture.scene)!;
      expect(capture.mock.calls.some(([, view]) => view.focalLength === boxFocal)).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledOnce();

      fixture.scene.opticalZoom = true;
      box.syncFaces(fixture.scene);
      expect(
        renderer.draw(main as unknown as CanvasRenderingContext2D, fixture.scene, host, component)
      ).toBe(true);
      expect(capture.mock.calls.some(([, view]) => view.focalLength === boxFocal)).toBe(true);
      expect(
        capture.mock.calls.some(
          ([, view]) => view.focalLength === getMirrorFrameFocalLength(host, fixture.scene)
        )
      ).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    } finally {
      capture.mockRestore();
    }
  });

  it('preserves the Box3D viewport approach angle under a shared group rotation', () => {
    const fixture = createSceneFixture();
    fixture.scene.box3dPerspective = 1.5;
    fixture.scene.camera.zoom = 1.25;
    const boxes = [
      new Box3DObject(fixture.game, 'mirror_box'),
      new Box3DObject(fixture.game, 'view_box'),
    ];
    boxes[0].x = -28;
    boxes[0].rotationX = 12;
    boxes[0].rotationY = 18;
    boxes[0].rotationZ = -7;
    boxes[1].x = 30;
    boxes[1].z = 14;
    boxes[1].rotationX = -9;
    boxes[1].rotationY = -16;
    boxes[1].rotationZ = 11;
    const faces = boxes.map((box, boxIndex) => {
      fixture.scene.addEntity(box as any);
      const face = new QuadObject(fixture.game, `box_${boxIndex}_face_0`);
      face.box3dFaceIndex = 0;
      face.spatial = { parentNodeId: box.name, relation: 'in' };
      fixture.scene.addEntity(face);
      box.syncFaces(fixture.scene);
      return face;
    });
    const [host, viewportTarget] = faces;
    const component: MirrorComponent = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: viewportTarget.name },
      approachAxis: 'viewportU',
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    const view: MirrorFrameView = {
      center: { x: 320, y: 180 },
      camera: { x: fixture.scene.camera.x, y: fixture.scene.camera.y },
      zoom: fixture.scene.camera.zoom,
      focalLength: getMirrorFrameFocalLength(host, fixture.scene)!,
    };
    const measure = () => {
      const aperture = captureMirrorFrameCorners(host, view, fixture.scene)!;
      const optical = resolveMirrorOpticalPlane(component, host, aperture, fixture.scene, view)!;
      const viewport = resolveMirrorViewport(component, fixture.scene, view)!;
      const axis = getMirrorApproachAxis(component, viewport, optical.plane, true)!;
      const axisLength = Math.hypot(axis.x, axis.y, axis.z);
      const normal = optical.plane.normal;
      const normalLength = Math.hypot(normal.x, normal.y, normal.z);
      const signedAngle =
        (axis.x * normal.x + axis.y * normal.y + axis.z * normal.z) / (axisLength * normalLength);
      expect(getSignedDistanceToPlane({ x: 0, y: 0, z: 0 }, optical.plane)!).toBeGreaterThan(0);
      return Math.abs(signedAngle);
    };
    const before = measure();
    for (const [direction, degrees] of [
      [{ x: 1, y: 0, z: 0 }, 17],
      [{ x: 0, y: 1, z: 0 }, -23],
      [{ x: 0, y: 0, z: 1 }, 11],
    ] as const) {
      for (const box of boxes) box.rotateAroundWorldAxis({ x: 0, y: 0, z: 0 }, direction, degrees);
      for (const box of boxes) box.syncFaces(fixture.scene);
      expect(measure()).toBeCloseTo(before, 8);
    }
  });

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
    expect(unavailable.getDiagnostics(host)?.failureReason).toBe('target-unavailable');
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
    expect(noCanvas.getDiagnostics(host)?.failureReason).toBe('invalid-frame');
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
      failureReason: null,
    });

    host.x += 1;
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    expect(renderer.getDiagnostics(host)?.updates).toBe(2);
    expect(renderer.release(host)).toBe(true);
    expect(renderer.getDiagnostics(host)).toBeNull();
  });

  it('invalidates an onChange frame when a non-image source moves', () => {
    const { scene, host, component } = createMirrorFixture();
    component.updateMode = 'onChange';
    const source = new Entity(host.game, 0, 0, 12, 12, 'Static');
    source.parallax = 1.2;
    scene.addEntity(source);
    const sourceRenderer = { render: vi.fn() };
    const backing = createTarget();
    const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
    const ctx = new TestContext(640, 480) as unknown as CanvasRenderingContext2D;
    vi.spyOn(host, 'render').mockImplementation(() => undefined);

    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledOnce();
    expect(
      sourceRenderer.render.mock.calls[0][1].some((command) => command.source === source)
    ).toBe(true);

    source.x += 8;
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    expect(
      sourceRenderer.render.mock.calls[1][1].some((command) => command.source === source)
    ).toBe(true);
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

  it('refreshes ready source assets and changed source effects in onChange mode', () => {
    const { scene, host, component } = createMirrorFixture();
    component.updateMode = 'onChange';
    const source = new Entity(host.game, 0, 0, 12, 12, 'Static');
    source.parallax = 1.2;
    const image = { complete: false, naturalWidth: 0, naturalHeight: 0 } as HTMLImageElement;
    source.image = image;
    scene.addEntity(source);
    const sourceVisuals: VisualValues = {
      opacity: 1,
      blur: 0,
      brightness: 1,
      saturation: 1,
      contrast: 1,
      hueShift: 0,
    };
    const visualMods = new Map<Entity, VisualValues>([[source, sourceVisuals]]);
    const sourceRenderer = { render: vi.fn() };
    const backing = createTarget();
    const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
    const ctx = new TestContext(640, 480) as unknown as CanvasRenderingContext2D;
    vi.spyOn(host, 'render').mockImplementation(() => undefined);

    expect(renderer.draw(ctx, scene, host, component, visualMods)).toBe(true);
    image.complete = true;
    image.naturalWidth = 12;
    image.naturalHeight = 12;
    visualMods.set(source, { ...sourceVisuals, brightness: 1.4 });
    expect(renderer.draw(ctx, scene, host, component, visualMods)).toBe(true);

    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    expect(
      sourceRenderer.render.mock.calls[0][1].some((command) => command.source === source)
    ).toBe(true);
    expect(
      sourceRenderer.render.mock.calls[1][1].some((command) => command.source === source)
    ).toBe(true);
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
      component.distanceFadeEnabled = true;
      now = 4;
      expect(renderer.draw(ctx, scene, host, component)).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledTimes(4);
      component.maxDistancePx = 180;
      now = 5;
      expect(renderer.draw(ctx, scene, host, component)).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledTimes(5);
      component.invertDepthScaling = true;
      now = 6;
      expect(renderer.draw(ctx, scene, host, component)).toBe(true);
      expect(sourceRenderer.render).toHaveBeenCalledTimes(6);
    }
  );

  it('applies a live switch from fps30 to fps15 and starts the new cadence immediately', () => {
    const { scene, host, component } = createMirrorFixture();
    component.updateMode = 'fps30';
    const sourceRenderer = { render: vi.fn() };
    const backing = createTarget();
    const renderer = new MirrorRenderer({ createCanvas: () => backing.canvas, sourceRenderer });
    const ctx = new TestContext(640, 480) as unknown as CanvasRenderingContext2D;
    vi.spyOn(host, 'render').mockImplementation(() => undefined);
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);

    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    component.updateMode = 'fps15';
    now = 1;
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);

    now = 2;
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(2);
    now = 68;
    expect(renderer.draw(ctx, scene, host, component)).toBe(true);
    expect(sourceRenderer.render).toHaveBeenCalledTimes(3);
  });
});
