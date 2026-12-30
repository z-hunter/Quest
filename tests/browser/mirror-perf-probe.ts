import { Actor } from '../../src/entities/Actor';
import { Entity } from '../../src/entities/Entity';
import { QuadObject } from '../../src/entities/QuadObject';
import { SceneRenderer } from '../../src/graphics/SceneRenderer';
import type { MirrorRenderer } from '../../src/graphics/MirrorRenderer';
import {
  DEFAULT_MIRROR_WET_SURFACE,
  type MirrorComponent,
} from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const output = document.querySelector<HTMLElement>('#result');
const readFrequently = new URLSearchParams(location.search).get('readfreq') === '1';
const visualOnly = new URLSearchParams(location.search).get('visual') === '1' || readFrequently;
const wetProbe = visualOnly || new URLSearchParams(location.search).get('wet') === '1';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))] ?? 0;
}

async function run(): Promise<unknown> {
  assert(canvas && output, 'Probe canvas or result element is missing');
  if (wetProbe) {
    canvas.width = 420;
    canvas.height = 300;
  }
  const context = canvas.getContext('2d');
  assert(context, 'Canvas 2D context is unavailable');
  const { scene, game } = createSceneFixture('mirror_performance_probe');
  scene.camera.x = 0;
  scene.camera.y = 0;
  scene.camera.zoom = 1;

  for (let index = 0; index < (wetProbe ? 0 : 24); index++) {
    const source = new Entity(
      game,
      -210 + (index % 8) * 60,
      -100 + Math.floor(index / 8) * 90,
      38,
      48,
      `source-${index}`
    );
    source.color = index % 2 ? '#36c878' : '#58a0e8';
    source.filled = true;
    source.layer = 0;
    scene.addEntity(source);
  }
  for (const [index, color] of (wetProbe ? ['#ff4a26', '#25d6ff', '#ed42ff'] : []).entries()) {
    const lamp = new Actor(game, -155 + index * 155, 115, 10, 100, `neon-lamp-${index}`);
    lamp.image = null;
    lamp.animator = null;
    lamp.color = color;
    lamp.filled = true;
    lamp.layer = 0;
    scene.addEntity(lamp);
  }
  for (let index = 0; index < (wetProbe ? 6 : 0); index++) {
    const marking = new Actor(game, -190 + index * 66, 115, 24, 4, `road-marking-${index}`);
    marking.image = null;
    marking.animator = null;
    marking.color = '#d7d2c2';
    marking.filled = true;
    marking.layer = 0;
    marking.spatial = { relation: 'on' };
    scene.addEntity(marking);
  }

  const animationSheet = document.createElement('canvas');
  animationSheet.width = 16;
  animationSheet.height = 80;
  const animationContext = animationSheet.getContext('2d');
  assert(animationContext, 'Actor animation canvas context is unavailable');
  ['#e84b4b', '#44c96a', '#488fe8', '#e3ca43', '#ad62dc'].forEach((color, frame) => {
    animationContext.fillStyle = color;
    animationContext.fillRect(0, frame * 16, 16, 16);
  });
  const actors: Actor[] = [];
  for (let index = 0; index < 4; index++) {
    const actor = new Actor(game, -180 + index * 120, 115, 30, 60, `animated-actor-${index}`);
    actor.parallax = 1.2;
    actor.layer = 0;
    actor.spriteName = 'mirror-perf-actor';
    actor.image = animationSheet as unknown as HTMLImageElement;
    actor.animSets = {
      idle: { id: 'idle', up: null, down: 'mirror-perf-actor', left: null, right: null },
    };
    actor.animator = {
      currentAnimation: 'idle',
      animations: { idle: { frames: [0, 1, 2, 3, 4] } },
      currentFrame: 0,
      frameDuration: 100,
      frameTimer: 0,
      isPlaying: true,
      getCurrentFrame() {
        const index = Math.floor(this.currentFrame) % 5;
        return { x: 0, y: index * 16, w: 16, h: 16 };
      },
    } as unknown as Actor['animator'];
    scene.addEntity(actor);
    actors.push(actor);
  }

  const hosts: Array<{ host: Entity; component: MirrorComponent }> = [];
  for (let index = 0; index < 4; index++) {
    const host =
      index === 0 && wetProbe
        ? new QuadObject(game, 'mirror-wet-asphalt-floor')
        : new Entity(game, -180 + index * 120, 115, 100, 72, `mirror-${index}`);
    if (host instanceof QuadObject) {
      host.vertices = [
        { x: -210, y: 0, p: 1 },
        { x: 210, y: 0, p: 1 },
        { x: 210, y: 150, p: 1 },
        { x: -210, y: 150, p: 1 },
      ];
    }
    host.color = '#34414d';
    host.filled = true;
    host.layer = 2;
    const component: MirrorComponent = {
      type: 'Mirror',
      enabled: true,
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      updateMode: 'everyFrame',
      wetSurface: { ...DEFAULT_MIRROR_WET_SURFACE },
    };
    host.components = [component];
    scene.addEntity(host);
    hosts.push({ host, component });
  }

  const renderer = new SceneRenderer(game);
  const mirrors = (renderer as unknown as { mirrorRenderer: MirrorRenderer }).mirrorRenderer;
  const internals = mirrors as unknown as {
    createCanvas: () => HTMLCanvasElement | null;
    targets: WeakMap<Entity, { canvas: HTMLCanvasElement }>;
    reflectionTargets: WeakMap<Entity, { canvas: HTMLCanvasElement }>;
    sourceRenderer: {
      render: (
        target: CanvasRenderingContext2D,
        commands: readonly any[],
        visuals: ReadonlyMap<any, any>
      ) => void;
    };
  };
  const createCanvas = internals.createCanvas;
  let canvasAllocations = 0;
  internals.createCanvas = () => {
    canvasAllocations++;
    const target = createCanvas();
    if (target && readFrequently) {
      const getContext = target.getContext.bind(target);
      target.getContext = ((type: string, options?: CanvasRenderingContext2DSettings) =>
        getContext(
          type as '2d',
          type === '2d' && !options ? { willReadFrequently: true } : options
        )) as typeof target.getContext;
    }
    return target;
  };
  const sourceRenderer = internals.sourceRenderer;
  const originalSourceRender = sourceRenderer.render;
  const nativeGetImageData = CanvasRenderingContext2D.prototype.getImageData;
  const nativePutImageData = CanvasRenderingContext2D.prototype.putImageData;
  let activeStages: {
    source: number;
    read: number;
    filter: number;
    write: number;
    afterRead: number | null;
  } | null = null;
  const sourceObservations = new Map<string, { draws: number; actorFrameYs: Set<number> }>();
  const sourceObservationsByHost = new Map<
    string,
    { commandCount: number; sourceNames: Set<string>; actorFrameYs: Set<number> }
  >();
  sourceRenderer.render = (target, commands, visuals) => {
    const stageStarted = nativeNow();
    const targetHost = hosts.find(
      ({ host }) =>
        internals.targets.get(host)?.canvas === target.canvas ||
        internals.reflectionTargets.get(host)?.canvas === target.canvas
    );
    const hostObservation = targetHost
      ? (sourceObservationsByHost.get(targetHost.host.name) ?? {
          commandCount: 0,
          sourceNames: new Set<string>(),
          actorFrameYs: new Set<number>(),
        })
      : null;
    for (const command of commands) {
      if (hostObservation) {
        hostObservation.commandCount++;
        hostObservation.sourceNames.add(command.source.name);
      }
      const current = sourceObservations.get(command.source.name) ?? {
        draws: 0,
        actorFrameYs: new Set<number>(),
      };
      current.draws++;
      if (command.source instanceof Actor) {
        const frame = command.actorVisual?.frame ?? command.source.animator?.getCurrentFrame();
        if (frame) {
          current.actorFrameYs.add(frame.y);
          hostObservation?.actorFrameYs.add(frame.y);
        }
      }
      sourceObservations.set(command.source.name, current);
    }
    if (targetHost && hostObservation)
      sourceObservationsByHost.set(targetHost.host.name, hostObservation);
    originalSourceRender.call(sourceRenderer, target, commands, visuals);
    if (activeStages) activeStages.source += nativeNow() - stageStarted;
  };
  CanvasRenderingContext2D.prototype.getImageData = function (...args) {
    const started = nativeNow();
    const result = nativeGetImageData.apply(this, args);
    if (activeStages) {
      activeStages.read += nativeNow() - started;
      activeStages.afterRead = nativeNow();
    }
    return result;
  };
  CanvasRenderingContext2D.prototype.putImageData = function (...args) {
    const started = nativeNow();
    if (activeStages?.afterRead !== null && activeStages?.afterRead !== undefined) {
      activeStages.filter += started - activeStages.afterRead;
      activeStages.afterRead = null;
    }
    nativePutImageData.apply(this, args);
    if (activeStages) activeStages.write += nativeNow() - started;
  };

  const results: Array<Record<string, unknown>> = [];
  const repeats = 2;
  const warmupFrames = 10;
  const measuredFrames = 12;
  let animationTick = 0;
  let syntheticTime = 1000;
  const nativeNow = performance.now.bind(performance);
  const originalPerformanceNow = performance.now;
  Object.defineProperty(performance, 'now', {
    configurable: true,
    value: () => syntheticTime,
  });

  try {
    for (const mirrorCount of visualOnly ? [] : [1, 4]) {
      for (const renderScale of wetProbe ? [0.5, 1] : [0.5, 1, 2]) {
        for (const mode of (wetProbe
          ? ['everyFrame', 'fps30']
          : ['everyFrame', 'onChange', 'fps30', 'fps15']) as const) {
          for (const camera of ['stationary', 'moving'] as const) {
            for (const enabled of [false, true]) {
              for (const wetSurface of enabled && wetProbe ? [false, true] : [false]) {
                hosts.forEach(({ host, component }) => {
                  mirrors.release(host);
                  component.enabled = false;
                  if (component.wetSurface) component.wetSurface.enabled = false;
                });
                const selected = hosts.slice(0, mirrorCount);
                selected.forEach(({ component }) => {
                  component.enabled = enabled;
                  component.updateMode = mode;
                  component.renderScale = renderScale;
                  if (component.wetSurface) component.wetSurface.enabled = wetSurface;
                });

                const allocationsBefore = canvasAllocations;
                animationTick = 0;
                let localCameraTick = 0;
                sourceObservations.clear();
                sourceObservationsByHost.clear();
                for (let frame = 0; frame < warmupFrames; frame++) {
                  scene.camera.x = camera === 'moving' ? localCameraTick++ * 0.35 : 0;
                  actors.forEach((actor) => {
                    actor.animator!.currentFrame = (animationTick % 5) + 0.25;
                    actor.animator!.frameTimer = (animationTick % 5) * 20;
                  });
                  animationTick++;
                  renderer.render(context, scene);
                  syntheticTime += 1000 / 60;
                  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
                }
                const allocationsAfterWarmup = canvasAllocations;
                const updateCounts = selected.map(
                  ({ host }) => mirrors.getDiagnostics(host)?.updates ?? 0
                );
                const skipCounts = selected.map(
                  ({ host }) => mirrors.getDiagnostics(host)?.cacheSkips ?? 0
                );
                const frameSamples: number[] = [];
                const stageSamples = {
                  source: [] as number[],
                  read: [] as number[],
                  filter: [] as number[],
                  write: [] as number[],
                  compose: [] as number[],
                };
                const windowMeanMs: number[] = [];

                for (let repeat = 0; repeat < repeats; repeat++) {
                  let windowTotal = 0;
                  for (let frame = 0; frame < measuredFrames; frame++) {
                    scene.camera.x = camera === 'moving' ? localCameraTick++ * 0.35 : 0;
                    actors.forEach((actor) => {
                      actor.animator!.currentFrame = (animationTick % 5) + 0.25;
                      actor.animator!.frameTimer = (animationTick % 5) * 20;
                    });
                    animationTick++;
                    const started = nativeNow();
                    activeStages = { source: 0, read: 0, filter: 0, write: 0, afterRead: null };
                    renderer.render(context, scene);
                    const elapsed = nativeNow() - started;
                    stageSamples.source.push(activeStages.source);
                    stageSamples.read.push(activeStages.read);
                    stageSamples.filter.push(activeStages.filter);
                    stageSamples.write.push(activeStages.write);
                    stageSamples.compose.push(
                      Math.max(
                        0,
                        elapsed -
                          activeStages.source -
                          activeStages.read -
                          activeStages.filter -
                          activeStages.write
                      )
                    );
                    activeStages = null;
                    frameSamples.push(elapsed);
                    windowTotal += elapsed;
                    syntheticTime += 1000 / 60;
                    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
                  }
                  windowMeanMs.push(windowTotal / measuredFrames);
                }

                const diagnosticRows = selected.map(({ host }) => {
                  const diagnostic = mirrors.getDiagnostics(host);
                  const target = internals.targets.get(host);
                  return {
                    host: host.name,
                    updates: diagnostic?.updates ?? 0,
                    cacheSkips: diagnostic?.cacheSkips ?? 0,
                    candidateCount: diagnostic?.candidateCount ?? 0,
                    drawnCount: diagnostic?.drawnCount ?? 0,
                    targetPixels: diagnostic?.targetPixels ?? 0,
                    targetSize: target ? [target.canvas.width, target.canvas.height] : null,
                    failureReason: diagnostic?.failureReason ?? null,
                    wetSurfaceWarning: diagnostic?.wetSurfaceWarning ?? null,
                  };
                });
                results.push({
                  mirrors: mirrorCount,
                  renderScale,
                  updateMode: mode,
                  camera,
                  enabled,
                  wetSurface,
                  animatedActor: true,
                  repeats,
                  framesPerRepeat: measuredFrames,
                  warmupFrames,
                  frameP50Ms: percentile(frameSamples, 0.5),
                  frameP95Ms: percentile(frameSamples, 0.95),
                  stageP50Ms: Object.fromEntries(
                    Object.entries(stageSamples).map(([stage, samples]) => [
                      stage,
                      percentile(samples, 0.5),
                    ])
                  ),
                  stageP95Ms: Object.fromEntries(
                    Object.entries(stageSamples).map(([stage, samples]) => [
                      stage,
                      percentile(samples, 0.95),
                    ])
                  ),
                  windowMeanMs,
                  allocationsWarmup: allocationsAfterWarmup - allocationsBefore,
                  allocationsMeasured: canvasAllocations - allocationsAfterWarmup,
                  updateDelta: selected.map(
                    ({ host }, index) =>
                      (mirrors.getDiagnostics(host)?.updates ?? 0) - updateCounts[index]
                  ),
                  cacheSkipDelta: selected.map(
                    ({ host }, index) =>
                      (mirrors.getDiagnostics(host)?.cacheSkips ?? 0) - skipCounts[index]
                  ),
                  diagnostics: diagnosticRows,
                  sourceCommands: Object.fromEntries(
                    [...sourceObservations].map(([name, observation]) => [
                      name,
                      {
                        draws: observation.draws,
                        actorFrameYs: [...observation.actorFrameYs],
                      },
                    ])
                  ),
                  commandsByHost: Object.fromEntries(
                    [...sourceObservationsByHost].map(([host, observation]) => [
                      host,
                      {
                        commandCount: observation.commandCount,
                        sourceNames: [...observation.sourceNames],
                        actorFrameYs: [...observation.actorFrameYs],
                      },
                    ])
                  ),
                });
              }
            }
          }
        }
      }
    }
  } finally {
    Object.defineProperty(performance, 'now', {
      configurable: true,
      value: originalPerformanceNow,
    });
    internals.createCanvas = createCanvas;
    sourceRenderer.render = originalSourceRender;
  }

  const comparisons = document.querySelectorAll<HTMLCanvasElement>('[data-mirror-comparison]');
  if (comparisons[0]?.parentElement?.parentElement)
    comparisons[0].parentElement.parentElement.hidden = !wetProbe;
  for (const wetSurface of wetProbe ? [false, true] : []) {
    hosts.forEach(({ host, component }) => {
      mirrors.release(host);
      component.enabled = host.name === 'mirror-wet-asphalt-floor';
      component.updateMode = 'everyFrame';
      component.renderScale = 1;
      if (component.wetSurface) component.wetSurface.enabled = wetSurface;
    });
    scene.camera.x = 0;
    scene.camera.y = 0;
    renderer.render(context, scene);
    const comparison = comparisons[wetSurface ? 1 : 0];
    const comparisonContext = comparison?.getContext('2d');
    if (comparison && comparisonContext) comparisonContext.drawImage(canvas, 0, 0);
  }
  if (wetProbe) {
    hosts.forEach(({ host, component }) => {
      mirrors.release(host);
      component.enabled = host.name === 'mirror-wet-asphalt-floor';
      component.updateMode = 'everyFrame';
      component.renderScale = 1;
      if (component.wetSurface) component.wetSurface.enabled = true;
    });
    scene.camera.x = 12;
    renderer.render(context, scene);
    const panned = comparisons[2];
    const pannedContext = panned?.getContext('2d');
    if (panned && pannedContext) pannedContext.drawImage(canvas, 0, 0);
  }
  const rafIntervals: Record<string, number[]> = { off: [], on: [] };
  const rafRenderMs: Record<string, number[]> = { off: [], on: [] };
  const rafReadMs: Record<string, number[]> = { off: [], on: [] };
  const rafFilterMs: Record<string, number[]> = { off: [], on: [] };
  const rafWriteMs: Record<string, number[]> = { off: [], on: [] };
  if (wetProbe) {
    for (const wetSurface of [false, true]) {
      hosts.forEach(({ host, component }) => {
        mirrors.release(host);
        component.enabled = host.name === 'mirror-wet-asphalt-floor';
        component.updateMode = 'everyFrame';
        component.renderScale = 1;
        if (component.wetSurface) component.wetSurface.enabled = wetSurface;
      });
      let previous: number | null = null;
      for (let frame = 0; frame < 60; frame++) {
        await new Promise<void>((resolve) => {
          requestAnimationFrame((timestamp) => {
            if (previous !== null)
              rafIntervals[wetSurface ? 'on' : 'off'].push(timestamp - previous);
            previous = timestamp;
            const stageName = wetSurface ? 'on' : 'off';
            const started = nativeNow();
            activeStages = { source: 0, read: 0, filter: 0, write: 0, afterRead: null };
            renderer.render(context, scene);
            rafRenderMs[stageName].push(nativeNow() - started);
            rafReadMs[stageName].push(activeStages.read);
            rafFilterMs[stageName].push(activeStages.filter);
            rafWriteMs[stageName].push(activeStages.write);
            activeStages = null;
            resolve();
          });
        });
      }
    }
  }
  CanvasRenderingContext2D.prototype.getImageData = nativeGetImageData;
  CanvasRenderingContext2D.prototype.putImageData = nativePutImageData;
  const visualPngs = [...comparisons].map((comparison) => {
    const floor = document.createElement('canvas');
    floor.width = 420;
    floor.height = 150;
    const floorContext = floor.getContext('2d');
    if (!floorContext) return '';
    floorContext.fillStyle = '#34414d';
    floorContext.fillRect(0, 0, floor.width, floor.height);
    floorContext.drawImage(comparison, 0, 150, 420, 150, 0, 0, 420, 150);
    return floor.toDataURL('image/png');
  });
  (window as Window & { __MIRROR_VISUAL_PNGS__?: string[] }).__MIRROR_VISUAL_PNGS__ = visualPngs;
  const comparisonStats = [...comparisons].map((comparison) => {
    const pixels = comparison
      .getContext('2d')!
      .getImageData(0, 0, comparison.width, comparison.height).data;
    let nonTransparent = 0;
    let saturated = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] > 0) nonTransparent++;
      const max = Math.max(pixels[index], pixels[index + 1], pixels[index + 2]);
      const min = Math.min(pixels[index], pixels[index + 1], pixels[index + 2]);
      if (max > 80 && max - min > 35) saturated++;
    }
    return { nonTransparent, saturated };
  });

  return {
    probeMode: wetProbe ? 'wet-surface-street' : 'mirror-baseline',
    reflectionContextWillReadFrequently: readFrequently,
    browser: navigator.userAgent,
    canvas: `${canvas.width}x${canvas.height}`,
    timingClock:
      'Synthetic 60 Hz frame timestamps for update-mode scheduling; render duration uses native wall clock',
    allocationCounter:
      'MirrorRenderer.createCanvas calls (includes retained target and source scratch/frame canvases)',
    repeatCount: repeats,
    framesPerRepeat: measuredFrames,
    warmupFrames,
    sceneEntities: scene.entities.length,
    comparisonStats,
    realRafIntervalMs: Object.fromEntries(
      Object.entries(rafIntervals).map(([mode, intervals]) => [
        mode,
        {
          count: intervals.length,
          p50: percentile(intervals, 0.5),
          p95: percentile(intervals, 0.95),
        },
      ])
    ),
    realRafRenderMs: Object.fromEntries(
      Object.entries(rafRenderMs).map(([mode, samples]) => [
        mode,
        {
          count: samples.length,
          p50: percentile(samples, 0.5),
          p95: percentile(samples, 0.95),
          readP50: percentile(rafReadMs[mode], 0.5),
          filterP50: percentile(rafFilterMs[mode], 0.5),
          writeP50: percentile(rafWriteMs[mode], 0.5),
        },
      ])
    ),
    diagnosticProblems: results.flatMap((run) =>
      (run.diagnostics as Array<Record<string, unknown>>)
        .filter((diagnostic) => diagnostic.failureReason || diagnostic.wetSurfaceWarning)
        .map((diagnostic) => ({ wetSurface: run.wetSurface, diagnostic }))
    ),
    animatedActors: actors.map((actor) => ({
      name: actor.name,
      animationFrames: 5,
      frameAdvancedEveryRenderedFrame: true,
      rendererReadOnlyAnimationSampling: true,
    })),
    results,
  };
}

void run()
  .then((result) => {
    (window as Window & { __MIRROR_PERF_PROBE__?: unknown }).__MIRROR_PERF_PROBE__ = result;
    if (output) output.textContent = JSON.stringify(result, null, 2);
  })
  .catch((error: unknown) => {
    if (output)
      output.textContent = error instanceof Error ? (error.stack ?? error.message) : String(error);
    throw error;
  });
