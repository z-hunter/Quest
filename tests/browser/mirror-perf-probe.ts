import { Actor } from '../../src/entities/Actor';
import { Entity } from '../../src/entities/Entity';
import { SceneRenderer } from '../../src/graphics/SceneRenderer';
import type { MirrorRenderer } from '../../src/graphics/MirrorRenderer';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import { createSceneFixture } from '../fixtures/sceneFactory';

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const output = document.querySelector<HTMLElement>('#result');

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))] ?? 0;
}

async function run(): Promise<unknown> {
  assert(canvas && output, 'Probe canvas or result element is missing');
  const context = canvas.getContext('2d');
  assert(context, 'Canvas 2D context is unavailable');
  const { scene, game } = createSceneFixture('mirror_performance_probe');
  scene.camera.x = 0;
  scene.camera.y = 0;
  scene.camera.zoom = 1;

  for (let index = 0; index < 24; index++) {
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
    const host = new Entity(game, -180 + index * 120, 115, 100, 72, `mirror-${index}`);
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
    return createCanvas();
  };
  const sourceRenderer = internals.sourceRenderer;
  const originalSourceRender = sourceRenderer.render;
  const sourceObservations = new Map<string, { draws: number; actorFrameYs: Set<number> }>();
  const sourceObservationsByHost = new Map<
    string,
    { commandCount: number; sourceNames: Set<string>; actorFrameYs: Set<number> }
  >();
  sourceRenderer.render = (target, commands, visuals) => {
    const targetHost = hosts.find(
      ({ host }) => internals.targets.get(host)?.canvas === target.canvas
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
    for (const mirrorCount of [1, 4]) {
      for (const renderScale of [0.5, 1, 2]) {
        for (const mode of ['everyFrame', 'onChange', 'fps30', 'fps15'] as const) {
          for (const camera of ['stationary', 'moving'] as const) {
            for (const enabled of [false, true]) {
              hosts.forEach(({ host, component }) => {
                mirrors.release(host);
                component.enabled = false;
              });
              const selected = hosts.slice(0, mirrorCount);
              selected.forEach(({ component }) => {
                component.enabled = enabled;
                component.updateMode = mode;
                component.renderScale = renderScale;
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
              }
              const allocationsAfterWarmup = canvasAllocations;
              const updateCounts = selected.map(
                ({ host }) => mirrors.getDiagnostics(host)?.updates ?? 0
              );
              const skipCounts = selected.map(
                ({ host }) => mirrors.getDiagnostics(host)?.cacheSkips ?? 0
              );
              const frameSamples: number[] = [];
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
                  renderer.render(context, scene);
                  const elapsed = nativeNow() - started;
                  frameSamples.push(elapsed);
                  windowTotal += elapsed;
                  syntheticTime += 1000 / 60;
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
                };
              });
              results.push({
                mirrors: mirrorCount,
                renderScale,
                updateMode: mode,
                camera,
                enabled,
                animatedActor: true,
                repeats,
                framesPerRepeat: measuredFrames,
                warmupFrames,
                frameP50Ms: percentile(frameSamples, 0.5),
                frameP95Ms: percentile(frameSamples, 0.95),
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
  } finally {
    Object.defineProperty(performance, 'now', {
      configurable: true,
      value: originalPerformanceNow,
    });
    internals.createCanvas = createCanvas;
    sourceRenderer.render = originalSourceRender;
  }

  return {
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
