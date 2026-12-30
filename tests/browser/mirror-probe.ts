import { Actor } from '../../src/entities/Actor';
import { Entity } from '../../src/entities/Entity';
import { SceneRenderer } from '../../src/graphics/SceneRenderer';
import { QuadObject } from '../../src/entities/QuadObject';
import { captureMirrorFrameCorners } from '../../src/graphics/MirrorFrame';
import { buildMirrorCommands } from '../../src/graphics/MirrorCommands';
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
  let cyan = 0;
  let magenta = 0;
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
      if (g > 150 && b > 150 && r < 80) cyan++;
      if (r > 150 && b > 150 && g < 100) magenta++;
    }
  }
  return { green, outsideGreen, edgeGreen, yellow, cyan, magenta, red, greenBounds };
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
  animator: { currentFrameIndex: number; state: string; direction: string },
  quads: QuadObject[]
) {
  return JSON.stringify({
    camera: { x: camera.x, y: camera.y, zoom: camera.zoom },
    host: host.toJSON(),
    source: source.toJSON(),
    quads: quads.map((quad) => ({
      json: quad.toJSON(),
      vertices: quad.vertices,
      dynamicCanvasSize: quad.dynamicCanvasSource
        ? [quad.dynamicCanvasSource.width, quad.dynamicCanvasSource.height]
        : null,
    })),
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
    reflectQuads: true,
    renderScale: 1,
    updateMode: 'everyFrame',
  };
  host.components = [component];
  const failures: string[] = [];

  const source = new Entity(game, 195, 20, 180, 100, 'green-source');
  source.parallax = 1;
  source.color = '#00e640';
  source.filled = true;
  source.layer = 0;

  const actor = new Actor(game, -25, 120, 30, 60, 'actor-source');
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
  const wallActor = new Actor(game, -25, 20, 30, 60, 'wall-actor-source');
  wallActor.parallax = 0.9;
  wallActor.color = '#ffe000';
  wallActor.filled = true;
  wallActor.layer = 0;
  wallActor.animator = {
    currentFrameIndex: 0,
    state: 'idle',
    direction: 'down',
    getCurrentFrame: () => null,
  } as any;

  const filledQuad = new QuadObject(game, 'filled-quad-source');
  filledQuad.vertices = [
    { x: -25, y: -25, p: 1 },
    { x: 25, y: -25, p: 1 },
    { x: 25, y: 25, p: 1 },
    { x: -25, y: 25, p: 1 },
  ];
  filledQuad.color = '#00d8e8';
  filledQuad.filled = true;
  filledQuad.layer = 0;

  const textureCanvas = document.createElement('canvas');
  textureCanvas.width = 8;
  textureCanvas.height = 8;
  const textureContext = textureCanvas.getContext('2d');
  assert(textureContext, 'Quad texture canvas context is unavailable');
  textureContext.fillStyle = '#e000d8';
  textureContext.fillRect(0, 0, 8, 8);
  const texturedQuad = new QuadObject(game, 'textured-quad-source');
  texturedQuad.vertices = [
    { x: -25, y: -25, p: 1 },
    { x: 25, y: -25, p: 1 },
    { x: 25, y: 25, p: 1 },
    { x: -25, y: 25, p: 1 },
  ];
  texturedQuad.dynamicCanvasSource = textureCanvas;
  texturedQuad.layer = 0;

  // This same-plane non-source masks the ordinary source draw outside the mirror aperture.
  const sourceMask = new Entity(game, 195, 20, 180, 100, 'source-mask');
  sourceMask.type = 'ProbeOccluder';
  sourceMask.parallax = 0.5;
  sourceMask.color = '#101820';
  sourceMask.layer = 1;

  const wallActorMask = new Entity(
    game,
    wallActor.x,
    wallActor.y,
    wallActor.width + 10,
    wallActor.height + 10,
    'wall-actor-mask'
  );
  wallActorMask.type = 'ProbeOccluder';
  wallActorMask.parallax = 0.5;
  wallActorMask.color = '#101820';
  wallActorMask.layer = 1;

  scene.addEntity(source);
  scene.addEntity(actor);
  scene.addEntity(wallActor);
  scene.addEntity(filledQuad);
  scene.addEntity(texturedQuad);
  scene.addEntity(sourceMask);
  scene.addEntity(wallActorMask);
  scene.addEntity(host);

  const renderer = new SceneRenderer(game);
  const probeQuads = [filledQuad, texturedQuad];
  const before = snapshot(scene.camera, host, source, actor, animator, probeQuads);
  const basePixels = renderPixels(ctx, renderer, scene);
  const baseBounds = hostBounds(canvas, scene.camera, host);
  const base = scanPixels(basePixels, canvas.width, baseBounds);
  const wallMeasure = (
    only: Entity,
    predicate: (rgba: Uint8ClampedArray, offset: number) => boolean,
    bounds = baseBounds
  ) => {
    const isolatedComponent = {
      ...component,
      reflectActors: only instanceof Actor,
      reflectStatics: only === source || only === wallActor,
      reflectQuads: only instanceof QuadObject,
    };
    for (const item of [source, actor, wallActor, filledQuad, texturedQuad])
      item.visible = item === only || item === source;
    host.components = [isolatedComponent];
    const beforeRender = JSON.stringify({ camera: scene.camera, source: only.toJSON() });
    const reflected = renderPixels(ctx, renderer, scene);
    host.components = [];
    const direct = renderPixels(ctx, renderer, scene);
    assert(
      beforeRender === JSON.stringify({ camera: scene.camera, source: only.toJSON() }),
      `Wall rendering mutated ${only.name}`
    );
    let pixels = 0;
    for (let y = bounds.top; y < bounds.bottom; y++) {
      for (let x = bounds.left; x < bounds.right; x++) {
        const offset = (y * canvas.width + x) * 4;
        if (predicate(reflected, offset) && !predicate(direct, offset)) pixels++;
      }
    }
    return pixels;
  };
  const wallSources = {
    actor: wallMeasure(
      wallActor,
      (data, offset) => data[offset] > 180 && data[offset + 1] > 180 && data[offset + 2] < 50
    ),
    filledQuad: wallMeasure(
      filledQuad,
      (data, offset) => data[offset + 1] > 150 && data[offset + 2] > 150 && data[offset] < 80
    ),
    texturedQuad: wallMeasure(
      texturedQuad,
      (data, offset) => data[offset] > 150 && data[offset + 2] > 150 && data[offset + 1] < 100
    ),
  };
  [source, actor, wallActor, filledQuad, texturedQuad].forEach((item) => (item.visible = true));
  host.components = [component];
  const wallCandidates =
    buildMirrorCommands(scene, host, component, {
      center: { x: canvas.width / 2, y: canvas.height / 2 },
      camera: { x: scene.camera.x, y: scene.camera.y },
      zoom: scene.camera.zoom,
    })?.commands.map(({ source: candidate }) => candidate.name) ?? [];
  window.__MIRROR_PROBE__ = {
    status: 'running',
    checks: { baseline: base, baselineHostBounds: baseBounds },
  };
  const afterBase = snapshot(scene.camera, host, source, actor, animator, probeQuads);
  assert(base.green > 0, 'No green source pixels were reflected');
  if (!wallSources.actor) failures.push('Wall mirror did not reflect the Actor billboard');
  if (!wallSources.filledQuad) failures.push('Wall mirror did not reflect the filled Quad source');
  if (!wallSources.texturedQuad)
    failures.push('Wall mirror did not reflect the textured Quad source');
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
  wallActorMask.x = wallActor.x - camera.x * (wallActor.parallax - wallActorMask.parallax);
  wallActorMask.y = wallActor.y - camera.y * (wallActor.parallax - wallActorMask.parallax);
  const pannedBefore = snapshot(camera, host, source, actor, animator, probeQuads);
  const pannedPixels = renderPixels(ctx, renderer, scene);
  const pannedBounds = hostBounds(canvas, camera, host);
  const panned = scanPixels(pannedPixels, canvas.width, pannedBounds);
  host.components = [];
  const pannedWithoutMirror = renderPixels(ctx, renderer, scene);
  host.components = [component];
  let pannedActorReflection = 0;
  for (let y = pannedBounds.top; y < pannedBounds.bottom; y++) {
    for (let x = pannedBounds.left; x < pannedBounds.right; x++) {
      const offset = (y * canvas.width + x) * 4;
      const isActorPixel = (data: Uint8ClampedArray) =>
        data[offset] > 180 && data[offset + 1] > 180 && data[offset + 2] < 50;
      if (isActorPixel(pannedPixels) && !isActorPixel(pannedWithoutMirror)) pannedActorReflection++;
    }
  }
  const pannedAfter = snapshot(camera, host, source, actor, animator, probeQuads);
  const pannedWallSources = {
    filledQuad: wallMeasure(
      filledQuad,
      (data, offset) => data[offset + 1] > 150 && data[offset + 2] > 150 && data[offset] < 80,
      pannedBounds
    ),
    texturedQuad: wallMeasure(
      texturedQuad,
      (data, offset) => data[offset] > 150 && data[offset + 2] > 150 && data[offset + 1] < 100,
      pannedBounds
    ),
  };
  [source, actor, wallActor, filledQuad, texturedQuad].forEach((item) => (item.visible = true));
  host.components = [component];
  for (const [kind, count] of Object.entries(pannedWallSources)) {
    if (count === 0) failures.push(`Pan/zoom lost wall ${kind} reflection`);
  }
  assert(panned.green > 0, 'Reflection disappeared after camera pan/zoom');
  assert(
    pannedActorReflection > 0,
    'Actor reflection disappeared from the wall aperture after camera pan/zoom'
  );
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
    const sourceTop = name === 'floor-mirror' ? 110 : 160;
    const sourceLeft = name === 'floor-mirror' ? 155 : 90;
    const originalSourcePosition = { x: source.x, y: source.y };
    const originalActorPosition = { x: actor.x, y: actor.y };
    if (name === 'oblique-mirror') {
      source.x = 200;
      source.y = -40;
      actor.x = -160;
      actor.y = 80;
    }
    filledQuad.vertices = [
      { x: sourceLeft, y: sourceTop, p: 1 },
      { x: sourceLeft + 50, y: sourceTop, p: 1 },
      { x: sourceLeft + 50, y: sourceTop + 50, p: 1 },
      { x: sourceLeft, y: sourceTop + 50, p: 1 },
    ];
    texturedQuad.vertices = filledQuad.vertices.map((vertex) => ({ ...vertex }));
    const quad = new QuadObject(game, name);
    quad.vertices = vertices;
    quad.parallax = 1;
    quad.layer = 2;
    quad.components = [{ ...component, viewport: { kind: 'linked', targetName: quad.name } }];
    scene.addEntity(quad);
    const aperture = captureMirrorFrameCorners(quad, {
      center: { x: canvas.width / 2, y: canvas.height / 2 },
      camera: { x: scene.camera.x, y: scene.camera.y },
      zoom: scene.camera.zoom,
    })!.map(({ screen }) => screen);
    const sourceObjects = [source, actor, wallActor, filledQuad, texturedQuad];
    const originalVisibility = sourceObjects.map((item) => item.visible);
    const measure = (
      only: Entity,
      predicate: (rgba: Uint8ClampedArray, offset: number) => boolean
    ) => {
      sourceObjects.forEach((item) => (item.visible = item === only));
      source.visible = true;
      const currentComponent = {
        ...(quad.components[0] as MirrorComponent),
        reflectActors: only instanceof Actor,
        reflectStatics: only === source || only === wallActor,
        reflectQuads: only instanceof QuadObject,
      };
      quad.components = [currentComponent];
      const candidates =
        buildMirrorCommands(scene, quad, currentComponent, {
          center: { x: canvas.width / 2, y: canvas.height / 2 },
          camera: { x: scene.camera.x, y: scene.camera.y },
          zoom: scene.camera.zoom,
        })?.commands.map(({ source: candidate }) => candidate.name) ?? [];
      const candidatePosition = { x: only.x, y: only.y };
      const beforeRender = JSON.stringify({ camera: scene.camera, source: only.toJSON() });
      const reflected = renderPixels(ctx, renderer, scene);
      const afterRender = JSON.stringify({ camera: scene.camera, source: only.toJSON() });
      quad.components = [];
      const direct = renderPixels(ctx, renderer, scene);
      quad.components = [currentComponent];
      assert(beforeRender === afterRender, `${name} rendering mutated ${only.name}`);
      let pixels = 0;
      let outside = 0;
      let maxOutsideDistance = 0;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          const offset = (y * canvas.width + x) * 4;
          if (predicate(reflected, offset) && !predicate(direct, offset)) {
            pixels++;
            let inside = false;
            let edgeDistance = Infinity;
            const px = x + 0.5;
            const py = y + 0.5;
            for (let i = 0, j = aperture.length - 1; i < aperture.length; j = i++) {
              const a = aperture[i],
                b = aperture[j];
              if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x)
                inside = !inside;
              const dx = b.x - a.x,
                dy = b.y - a.y;
              const t = Math.max(
                0,
                Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy))
              );
              edgeDistance = Math.min(
                edgeDistance,
                Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
              );
            }
            if (!inside) {
              outside++;
              maxOutsideDistance = Math.max(maxOutsideDistance, edgeDistance);
            }
          }
        }
      }
      return { pixels, outside, maxOutsideDistance, candidates, position: candidatePosition };
    };
    const staticEvidence = measure(
      source,
      (data, offset) => data[offset + 1] > 180 && data[offset] < 50 && data[offset + 2] < 100
    );
    const actorEvidence = measure(
      actor,
      (data, offset) => data[offset] > 180 && data[offset + 1] > 180 && data[offset + 2] < 50
    );
    const filledEvidence = measure(
      filledQuad,
      (data, offset) => data[offset + 1] > 150 && data[offset + 2] > 150 && data[offset] < 80
    );
    const texturedEvidence = measure(
      texturedQuad,
      (data, offset) => data[offset] > 150 && data[offset + 2] > 150 && data[offset + 1] < 100
    );
    sourceObjects.forEach((item, index) => (item.visible = originalVisibility[index]));
    quad.components = [];
    scene.removeEntity(quad);
    const evidence = {
      static: staticEvidence,
      actor: actorEvidence,
      filledQuad: filledEvidence,
      texturedQuad: texturedEvidence,
      sourcePosition: { x: source.x, y: source.y },
      actorPosition: { x: actor.x, y: actor.y },
      filledQuadPosition: filledQuad.vertices[0],
      texturedQuadPosition: texturedQuad.vertices[0],
      aperture,
    };
    window.__MIRROR_PROBE__ = {
      status: 'running',
      checks: { ...(window.__MIRROR_PROBE__?.checks ?? {}), [name]: evidence },
    };
    source.x = originalSourcePosition.x;
    source.y = originalSourcePosition.y;
    actor.x = originalActorPosition.x;
    actor.y = originalActorPosition.y;
    if (staticEvidence.pixels === 0)
      failures.push(`${name} Quad did not reflect the Static source`);
    if (actorEvidence.pixels === 0)
      failures.push(`${name} Quad did not reflect the Actor billboard`);
    if (filledEvidence.pixels === 0)
      failures.push(`${name} Quad did not reflect the filled Quad source`);
    if (texturedEvidence.pixels === 0)
      failures.push(`${name} Quad did not reflect the textured Quad source`);
    for (const result of [staticEvidence, actorEvidence, filledEvidence, texturedEvidence]) {
      if (result.maxOutsideDistance > 1)
        failures.push(
          `${name} source escaped aperture by ${result.maxOutsideDistance.toFixed(2)}px`
        );
    }
    return evidence;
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

  const checks = {
    baseline: base,
    baselineHostBounds: baseBounds,
    wallSources: { ...wallSources, candidates: wallCandidates },
    pannedZoomed: panned,
    pannedActorReflection,
    pannedHostBounds: pannedBounds,
    pannedWallSources,
    floorQuad: floorEvidence,
    obliqueQuad: obliqueEvidence,
    foregroundOcclusion: occluded,
    stateUnchanged: true,
    fixture: {
      canvas: `${canvas.width}x${canvas.height}`,
      sourceP: source.parallax,
      hostP: host.parallax,
    },
  };
  if (failures.length) {
    window.__MIRROR_PROBE__ = { status: 'failed', checks, error: failures.join('; ') };
    throw new Error(failures.join('; '));
  }
  return {
    status: 'passed',
    checks,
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
