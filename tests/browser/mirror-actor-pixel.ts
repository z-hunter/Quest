import { Animator } from '../../src/core/Animator';
import { MirrorActorVisuals } from '../../src/graphics/MirrorActorVisuals';
import { drawProjectedSprite } from '../../src/graphics/ProjectedSprite';
import { createSceneFixture } from '../fixtures/sceneFactory';

type Result = {
  status: 'running' | 'passed' | 'failed';
  checks: Record<string, unknown>;
  error?: string;
};
declare global {
  interface Window {
    __MIRROR_ACTOR_PIXEL__?: Result;
  }
}

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function marker(data: Uint8ClampedArray, width: number, x: number, y: number) {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2]];
}

async function run(): Promise<Result> {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene');
  const output = document.querySelector<HTMLElement>('#result');
  assert(canvas && output, 'Canvas or result element is missing');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  assert(ctx, 'Canvas 2D context is unavailable');

  const atlas = document.createElement('canvas');
  atlas.width = 8;
  atlas.height = 16;
  const atlasContext = atlas.getContext('2d');
  assert(atlasContext, 'Atlas canvas context is unavailable');
  // The left marker indicates the selected side artwork; frame colors expose source phase.
  atlasContext.fillStyle = '#e02020';
  atlasContext.fillRect(0, 0, 2, 8);
  atlasContext.fillStyle = '#20d040';
  atlasContext.fillRect(0, 8, 2, 8);
  atlasContext.fillStyle = '#2040e0';
  atlasContext.fillRect(6, 0, 2, 8);
  atlasContext.fillStyle = '#e0d020';
  atlasContext.fillRect(6, 8, 2, 8);
  const image = new Image();
  image.src = atlas.toDataURL();
  await image.decode();

  const { game, addPlayer } = createSceneFixture('mirror_actor_pixel');
  const actor = addPlayer();
  actor.state = 'walk';
  actor.direction = 'down';
  actor.animSets.walk = { id: 'walk', up: 'back', down: 'front', left: null, right: 'side' };
  actor.animator = new Animator(actor);
  actor.animator.addAnimation(
    'walk',
    Array.from({ length: 4 }, () => ({ x: 0, y: 0, w: 8, h: 8 }))
  );
  actor.animator.currentAnimation = 'walk';
  actor.animator.currentFrame = 2;
  actor.animator.frameTimer = 50;
  actor.animator.frameDuration = 100;
  actor.baseWidth = 8;
  actor.baseHeight = 8;
  game.assets.loadSprite = async () => ({
    image,
    json: { x: 0, y: 0, width: 8, height: 8, frames: 2 },
  });

  const visuals = new MirrorActorVisuals();
  assert(visuals.resolve(actor, 'right') === null, 'Expected alternate artwork to load lazily');
  await Promise.resolve();
  const visual = visuals.resolve(actor, 'right');
  assert(visual, 'Alternate directional artwork did not resolve');
  ctx.imageSmoothingEnabled = false;
  assert(
    drawProjectedSprite({
      image: visual.image,
      frame: visual.frame,
      corners: [
        { x: 40, y: 20 },
        { x: 48, y: 20 },
        { x: 48, y: 28 },
        { x: 40, y: 28 },
      ],
      ctx,
      flipX: visual.flipX,
    }),
    'Projected alternate artwork did not draw'
  );
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const leftMarker = marker(pixels, canvas.width, 40, 23);
  const rightMarker = marker(pixels, canvas.width, 47, 23);
  assert(leftMarker[1] > 150 && leftMarker[0] < 80, `Wrong phase marker at left: ${leftMarker}`);
  assert(
    rightMarker[0] > 150 && rightMarker[1] > 150,
    `Asymmetric side art was flipped: ${rightMarker}`
  );
  assert(
    actor.direction === 'down' && actor.animator.currentFrame === 2,
    'Mirror sampling mutated source Actor state'
  );
  return {
    status: 'passed',
    checks: {
      leftMarker,
      rightMarker,
      selectedDirection: 'right',
      sourceFrame: actor.animator.currentFrame,
    },
  };
}

void run()
  .then((result) => {
    window.__MIRROR_ACTOR_PIXEL__ = result;
    document.querySelector('#result')!.textContent = JSON.stringify(result, null, 2);
  })
  .catch((error: unknown) => {
    const result: Result = {
      status: 'failed',
      checks: {},
      error: error instanceof Error ? error.message : String(error),
    };
    window.__MIRROR_ACTOR_PIXEL__ = result;
    document.querySelector('#result')!.textContent = JSON.stringify(result, null, 2);
  });
