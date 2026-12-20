import { describe, expect, it, vi } from 'vitest';
import { Animator } from '../../src/core/Animator';
import { Entity } from '../../src/entities/Entity';
import { createSceneFixture } from '../fixtures/sceneFactory';

function createMockContext() {
  const drawn: Array<{
    source: CanvasImageSource;
    args: number[];
    filter: string;
    alpha: number;
    composite: string;
  }> = [];
  const context = {
    canvas: { width: 800, height: 600 },
    filter: 'none',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1 })),
    drawImage: vi.fn((source: CanvasImageSource, ...args: number[]) => {
      drawn.push({
        source,
        args,
        filter: context.filter,
        alpha: context.globalAlpha,
        composite: context.globalCompositeOperation,
      });
    }),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
  return { context, drawn };
}

function createCanvas(width = 16, height = 16) {
  return { width, height } as HTMLCanvasElement;
}

describe('Entity dynamic canvas source', () => {
  it('draws the same changing canvas again on each render', () => {
    const fixture = createSceneFixture();
    const entity = fixture.addEntity('dynamic');
    const canvas = Object.assign(createCanvas(), { revision: 1 });
    entity.dynamicCanvasSource = canvas;
    const { context, drawn } = createMockContext();

    entity.render(context);
    canvas.revision++;
    entity.render(context);

    expect(drawn).toHaveLength(2);
    expect(drawn.map(({ source }) => source)).toEqual([canvas, canvas]);
    expect(canvas.revision).toBe(2);
  });

  it('draws through the Entity transform with its visual effects', () => {
    const fixture = createSceneFixture();
    const entity = new Entity(fixture.game, 40, 50, 20, 30, 'dynamic');
    entity.flipX = true;
    entity.flipY = true;
    entity.opacity = 0.5;
    entity.blur = 2;
    entity.brightness = 1.2;
    entity.saturation = 0.7;
    entity.contrast = 1.1;
    entity.hueShift = 25;
    entity.blendMode = 'screen';
    entity.dynamicCanvasSource = createCanvas();
    const { context, drawn } = createMockContext();

    entity.render(context);

    expect(context.translate).toHaveBeenCalledWith(40, 35);
    expect(context.rect).toHaveBeenCalledWith(30, 20, 20, 30);
    expect(context.clip).toHaveBeenCalled();
    expect(context.scale).toHaveBeenCalledWith(-1, -1);
    expect(drawn).toEqual([
      {
        source: entity.dynamicCanvasSource,
        args: [-10, -15, 20, 30],
        filter: 'blur(2px) brightness(1.2) saturate(0.7) contrast(1.1) hue-rotate(25deg)',
        alpha: 0.5,
        composite: 'screen',
      },
    ]);
  });

  it('supports alternate render options without changing the ordinary Entity pass', () => {
    const fixture = createSceneFixture();
    fixture.game.editor = { enabled: true } as any;
    const entity = new Entity(fixture.game, 5000, 5000, 20, 30, 'alternate-pass');
    entity.dynamicCanvasSource = createCanvas();
    entity.colliderWidth = 12;
    entity.colliderHeight = 18;
    entity.blendMode = 'screen';
    fixture.scene.addEntity(entity);

    const defaultPass = createMockContext();
    entity.render(defaultPass.context);
    expect(defaultPass.drawn).toHaveLength(0);

    const alternatePass = createMockContext();
    entity.render(alternatePass.context, undefined, {
      skipViewportCulling: true,
      skipEditor: true,
      blendMode: 'source-over',
    });
    expect(alternatePass.drawn).toHaveLength(1);
    expect(alternatePass.drawn[0].composite).toBe('source-over');
    expect(alternatePass.context.strokeRect).not.toHaveBeenCalled();

    fixture.game.editor.enabled = false;
    entity.x = 40;
    entity.y = 50;
    const ordinaryVisiblePass = createMockContext();
    entity.render(ordinaryVisiblePass.context);
    expect(ordinaryVisiblePass.drawn).toHaveLength(1);
    expect(ordinaryVisiblePass.drawn[0].composite).toBe('screen');
  });

  it.each([
    ['zero width', 0, 16],
    ['zero height', 16, 0],
  ])('falls back to the sprite when the dynamic canvas has %s', (_label, width, height) => {
    const fixture = createSceneFixture();
    const entity = fixture.addEntity('fallback');
    const sprite = { complete: true, naturalWidth: 8 } as HTMLImageElement;
    const frame = { x: 8, y: 4, w: 8, h: 8 };
    const getCurrentFrame = vi.fn(() => frame);
    entity.image = sprite;
    entity.animator = { getCurrentFrame } as unknown as Animator;
    const invalidCanvas = createCanvas(width, height);
    entity.dynamicCanvasSource = invalidCanvas;
    const { context, drawn } = createMockContext();

    entity.render(context);

    expect(drawn).toEqual([
      {
        source: sprite,
        args: [8, 4, 8, 8, -5, -5, 10, 10],
        filter: 'none',
        alpha: 1,
        composite: 'source-over',
      },
    ]);
    expect(getCurrentFrame).toHaveBeenCalledTimes(2);
    expect(entity.dynamicCanvasSource).toBe(invalidCanvas);
  });

  it('keeps sprite and animator state intact and omits the canvas from JSON', () => {
    const fixture = createSceneFixture();
    const entity = fixture.addEntity('transient');
    const sprite = { complete: true, naturalWidth: 8 } as HTMLImageElement;
    const animator = new Animator(entity);
    animator.addAnimation('idle', [{ x: 0, y: 0, w: 8, h: 8 }]);
    animator.play('idle');
    const canvas = createCanvas();
    entity.image = sprite;
    entity.animator = animator;
    entity.dynamicCanvasSource = canvas;
    const { context } = createMockContext();

    entity.render(context);

    expect(entity.image).toBe(sprite);
    expect(entity.animator).toBe(animator);
    expect(animator.currentAnimation).toBe('idle');
    expect(animator.currentFrame).toBe(0);
    expect(animator.frameTimer).toBe(0);
    expect(animator.isPlaying).toBe(true);
    expect(entity.toJSON()).not.toHaveProperty('dynamicCanvasSource');
  });
});
