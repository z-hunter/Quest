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
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

function run(): unknown {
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
  const results: unknown[] = [];
  const repeats = 4;
  const warmupFrames = 30;
  const measuredFrames = 120;
  for (const count of [1, 4]) {
    const selected = hosts.slice(0, count);
    for (const mode of ['everyFrame', 'onChange', 'fps30', 'fps15'] as const) {
      for (const camera of ['stationary', 'moving'] as const) {
        for (const enabled of [false, true]) {
          hosts.forEach(({ component }) => {
            component.enabled = false;
          });
          selected.forEach(({ component }) => {
            component.enabled = enabled;
            component.updateMode = mode;
          });
          const windows: number[][] = [];
          for (let repeat = 0; repeat < repeats; repeat++) {
            for (let frame = 0; frame < warmupFrames; frame++) {
              scene.camera.x = camera === 'moving' ? frame * 0.35 : 0;
              renderer.render(context, scene);
            }
            const start = performance.now();
            for (let frame = 0; frame < measuredFrames; frame++) {
              scene.camera.x = camera === 'moving' ? (warmupFrames + frame) * 0.35 : 0;
              renderer.render(context, scene);
            }
            windows.push([(performance.now() - start) / measuredFrames]);
          }
          const perFrame = windows.flat();
          const mirrorDiagnostics = (renderer as unknown as { mirrorRenderer: MirrorRenderer })
            .mirrorRenderer;
          results.push({
            mirrors: count,
            mode,
            camera,
            enabled,
            repeats,
            framesPerRepeat: measuredFrames,
            p50Ms: percentile(perFrame, 0.5),
            p95Ms: percentile(perFrame, 0.95),
            windowMeanMs: windows.map((samples) => samples[0]),
            mirrorUpdates: enabled
              ? selected.map(({ host }) => mirrorDiagnostics.getDiagnostics(host)?.updates ?? 0)
              : 0,
          });
        }
      }
    }
  }
  return {
    browser: navigator.userAgent,
    canvas: `${canvas.width}x${canvas.height}`,
    repeatCount: repeats,
    framesPerRepeat: measuredFrames,
    warmupFrames,
    sceneEntities: scene.entities.length,
    results,
  };
}

try {
  const result = run();
  (window as Window & { __MIRROR_PERF_PROBE__?: unknown }).__MIRROR_PERF_PROBE__ = result;
  if (output) output.textContent = JSON.stringify(result, null, 2);
} catch (error) {
  if (output)
    output.textContent = error instanceof Error ? (error.stack ?? error.message) : String(error);
  throw error;
}
