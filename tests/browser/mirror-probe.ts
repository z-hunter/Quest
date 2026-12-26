import { Actor } from '../../src/entities/Actor';
import { Entity } from '../../src/entities/Entity';
import { SceneRenderer } from '../../src/graphics/SceneRenderer';
import { QuadObject } from '../../src/entities/QuadObject';
import { captureMirrorFrameCorners } from '../../src/graphics/MirrorFrame';
import type { MirrorComponent } from '../../src/systems/ComponentSystem';
import type { Scene } from '../../src/scene/Scene';
import { createSceneFixture } from '../fixtures/sceneFactory';

// Run: npm run dev -- --host 127.0.0.1, then open /tests/browser/mirror-probe.html.
// Read the JSON result from #result or window.__MIRROR_PROBE__ in Playwright.
type ProbeResult = {
  status: 'running' | 'passed' | 'failed';
  checks: Record<string, unknown>;
  error?: string;
};

declare global {
  interface Window {
    __MIRROR_PROBE__?: ProbeResult;
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#scene');
const output = document.querySelector<HTMLElement>('#result');

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function renderPixels(ctx: CanvasRenderingContext2D, renderer: SceneRenderer, scene: Scene) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#101820';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  renderer.render(ctx, scene);
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
}

function scanPixels(
  data: Uint8ClampedArray,
  width: number,
  aperture: { left: number; right: number; top: number; bottom: number }
) {
  let green = 0;
  let outsideGreen = 0;
  let edgeGreen = 0;
  let yellow = 0;
  let red = 0;
  let greenBounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (let y = 0; y < 480; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const r = data[offset];
      const g = data[offset + 1];
      const b = data[offset + 2];
      if (g > 180 && r < 50 && b < 100) {
        green++;
        greenBounds = {
          left: Math.min(greenBounds.left, x),
          right: Math.max(greenBounds.right, x),
          top: Math.min(greenBounds.top, y),
          bottom: Math.max(greenBounds.bottom, y),
        };
        if (x < aperture.left || x >= aperture.right || y < aperture.top || y >= aperture.bottom)
          outsideGreen++;
        if (x >= aperture.right - 10 && x < aperture.right) edgeGreen++;
      }
      if (r > 180 && g > 180 && b < 50) yellow++;
      if (r > 180 && g < 80 && b < 80) red++;
    }
  }
  return { green, outsideGreen, edgeGreen, yellow, red, greenBounds };
}

function hostBounds(
  canvas: HTMLCanvasElement,
  camera: { x: number; y: number; zoom: number },
  host: Entity
) {
  const centerX = canvas.width / 2 + (host.x - camera.x * host.parallax) * camera.zoom;
  const centerY =
    canvas.height / 2 + (host.y - host.height / 2 - camera.y * host.parallax) * camera.zoom;
  return {
    left: Math.round(centerX - (host.width * camera.zoom) / 2),
    right: Math.round(centerX + (host.width * camera.zoom) / 2),
    top: Math.round(centerY - (host.height * camera.zoom) / 2),
    bottom: Math.round(centerY + (host.height * camera.zoom) / 2),
  };
}

function snapshot(
  camera: { x: number; y: number; zoom: number },
  host: Entity,
  source: Entity,
  actor: Actor,
  animator: { currentFrameIndex: number; state: string; direction: string }
) {
  return JSON.stringify({
    camera: { x: camera.x, y: camera.y, zoom: camera.zoom },
    host: host.toJSON(),
    source: source.toJSON(),
    actor: {
      json: actor.toJSON(),
      direction: actor.direction,
      state: actor.state,
      animationSpeed: actor.animationSpeed,
      animator: {
        currentFrameIndex: animator.currentFrameIndex,
        state: animator.state,
        direction: animator.direction,
      },
    },
  });
}

function runProbe(): ProbeResult {
  assert(canvas && output, 'Probe canvas or result element is missing');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  assert(ctx, 'Canvas 2D context is unavailable');

  const fixture = createSceneFixture('mirror_browser_probe');
  const { scene, game } = fixture;
  scene.camera.x = 0;
  scene.camera.y = 0;
  scene.camera.zoom = 1;

  const host = new Entity(game, 0, 20, 180, 140, 'mirror-host');
  host.parallax = 0.5;
  host.color = '#3b4650';
  host.filled = true;
  host.layer = 2;
  const component: MirrorComponent = {
    type: 'Mirror',
    viewport: { kind: 'linked', targetName: host.name },
    vertexMap: [0, 1, 2, 3],
    heightOffset: 0,
    reflectActors: true,
    reflectStatics: true,
    reflectQuads: false,
    renderScale: 1,
    updateMode: 'everyFrame',
  };
  host.components = [component];

  const source = new Entity(game, 195, 20, 180, 100, 'green-source');
  source.parallax = 1;
  source.color = '#00e640';
  source.filled = true;
  source.layer = 0;

  const actor = new Actor(game, -25, 20, 30, 60, 'actor-source');
  actor.parallax = 0.9;
  actor.color = '#ffe000';
  actor.filled = true;
  actor.layer = 0;
  const animator = {
    currentFrameIndex: 0,
    state: 'idle',
    direction: 'down',
    getCurrentFrame: () => null,
  };
  actor.animator = animator as any;

  // This same-plane non-source masks the ordinary source draw outside the mirror aperture.
  const sourceMask = new Entity(game, 195, 20, 180, 100, 'source-mask');
  sourceMask.type = 'ProbeOccluder';
  sourceMask.parallax = 0.5;
  sourceMask.color = '#101820';
  sourceMask.layer = 1;

  scene.addEntity(source);
  scene.addEntity(actor);
  scene.addEntity(sourceMask);
  scene.addEntity(host);

  const renderer = new SceneRenderer(game);
  const before = snapshot(scene.camera, host, source, actor, animator);
  const basePixels = renderPixels(ctx, renderer, scene);
  const baseBounds = hostBounds(canvas, scene.camera, host);
  const base = scanPixels(basePixels, canvas.width, baseBounds);
  window.__MIRROR_PROBE__ = {
    status: 'running',
    checks: { baseline: base, baselineHostBounds: baseBounds },
  };
  const afterBase = snapshot(scene.camera, host, source, actor, animator);
  assert(base.green > 0, 'No green source pixels were reflected');
  assert(base.yellow > 0, 'Actor billboard was not reflected');
  assert(base.outsideGreen === 0, 'Green pixels escaped the mirror aperture');
  assert(base.edgeGreen > 0, 'Expected clipped source pixels at the aperture edge');
  assert(before === afterBase, 'Rendering mutated camera, host/source or actor animator state');

  const camera = scene.camera;
  camera.x = 30;
  camera.y = 18;
  camera.zoom = 1.4;
  // Keep the direct-source mask aligned as the source layer and host layer pan differently.
  sourceMask.x = source.x - camera.x * (source.parallax - sourceMask.parallax);
  sourceMask.y = source.y - camera.y * (source.parallax - sourceMask.parallax);
  const pannedBefore = snapshot(camera, host, source, actor, animator);
  const pannedPixels = renderPixels(ctx, renderer, scene);
  const pannedBounds = hostBounds(canvas, camera, host);
  const panned = scanPixels(pannedPixels, canvas.width, pannedBounds);
  const pannedAfter = snapshot(camera, host, source, actor, animator);
  assert(panned.green > 0, 'Reflection disappeared after camera pan/zoom');
  assert(
    panned.outsideGreen === 0 &&
      panned.greenBounds.left >= pannedBounds.left &&
      panned.greenBounds.right < pannedBounds.right &&
      panned.greenBounds.top >= pannedBounds.top &&
      panned.greenBounds.bottom < pannedBounds.bottom,
    'Panned reflection detached from or escaped its host aperture'
  );
  assert(pannedBefore === pannedAfter, 'Pan/zoom render mutated source or animator state');

  const probeQuad = (name: string, vertices: QuadObject['vertices']) => {
    const quad = new QuadObject(game, name);
    quad.vertices = vertices;
    quad.parallax = 1;
    quad.layer = 2;
    quad.components = [{ ...component, viewport: { kind: 'linked', targetName: source.name } }];
    scene.addEntity(quad);
    const reflectedPixels = renderPixels(ctx, renderer, scene);
    const aperture = captureMirrorFrameCorners(quad, {
      center: { x: canvas.width / 2, y: canvas.height / 2 },
      camera: { x: scene.camera.x, y: scene.camera.y },
      zoom: scene.camera.zoom,
    })!.map(({ screen }) => screen);
    quad.components = [];
    const directPixels = renderPixels(ctx, renderer, scene);
    scene.removeEntity(quad);
    let reflection = 0;
    let outside = 0;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const offset = (y * canvas.width + x) * 4;
        const green = (pixels: Uint8ClampedArray) =>
          pixels[offset + 1] > 180 && pixels[offset] < 50 && pixels[offset + 2] < 100;
        if (!green(reflectedPixels) || green(directPixels)) continue;
        reflection++;
        let inside = false;
        for (let i = 0, j = aperture.length - 1; i < aperture.length; j = i++) {
          const a = aperture[i],
            b = aperture[j];
          if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x)
            inside = !inside;
        }
        if (!inside) outside++;
      }
    }
    assert(reflection > 0, `${name} Quad did not show a reflected source`);
    assert(outside <= 8, `${name} reflection escaped its Quad aperture at ${outside} pixels`);
    return { reflectedPixels: reflection, outsideAperturePixels: outside, aperture };
  };
  const floorEvidence = probeQuad('floor-mirror', [
    { x: -110, y: 80, p: 0.6 },
    { x: 110, y: 80, p: 0.6 },
    { x: 180, y: 200, p: 1.1 },
    { x: -180, y: 200, p: 1.1 },
  ]);
  const obliqueEvidence = probeQuad('oblique-mirror', [
    { x: -150, y: 65, p: 0.55 },
    { x: 115, y: 95, p: 0.7 },
    { x: 150, y: 205, p: 1.15 },
    { x: -180, y: 175, p: 1.0 },
  ]);

  const foreground = new Entity(
    game,
    host.x,
    host.y,
    host.width + 12,
    host.height + 12,
    'foreground'
  );
  foreground.type = 'ProbeOccluder';
  foreground.parallax = host.parallax;
  foreground.color = '#e02020';
  foreground.layer = 3;
  scene.addEntity(foreground);
  const occludedPixels = renderPixels(ctx, renderer, scene);
  const occluded = scanPixels(occludedPixels, canvas.width, hostBounds(canvas, scene.camera, host));
  assert(occluded.green === 0, 'Foreground object did not occlude the mirror reflection');
  assert(occluded.red > 0, 'Foreground occluder was not rendered');

  return {
    status: 'passed',
    checks: {
      baseline: base,
      baselineHostBounds: baseBounds,
      pannedZoomed: panned,
      pannedHostBounds: pannedBounds,
      floorQuad: floorEvidence,
      obliqueQuad: obliqueEvidence,
      foregroundOcclusion: occluded,
      stateUnchanged: true,
      fixture: {
        canvas: `${canvas.width}x${canvas.height}`,
        sourceP: source.parallax,
        hostP: host.parallax,
      },
    },
  };
}

try {
  const result = runProbe();
  window.__MIRROR_PROBE__ = result;
  if (output) output.textContent = JSON.stringify(result, null, 2);
} catch (error) {
  const result: ProbeResult = {
    status: 'failed',
    checks: window.__MIRROR_PROBE__?.checks ?? {},
    error: error instanceof Error ? error.stack || error.message : String(error),
  };
  window.__MIRROR_PROBE__ = result;
  if (output) output.textContent = JSON.stringify(result, null, 2);
  console.error(error);
}
