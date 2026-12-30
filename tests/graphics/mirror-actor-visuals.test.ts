import { describe, expect, it, vi } from 'vitest';
import { Animator } from '../../src/core/Animator';
import {
  MirrorActorVisuals,
  mirrorAnimationFrameIndex,
} from '../../src/graphics/MirrorActorVisuals';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('MirrorActorVisuals', () => {
  it('samples unequal animation lengths, paused state and finished nonloop state', () => {
    const actor = createSceneFixture().addPlayer();
    const animator = new Animator(actor);
    animator.addAnimation(
      'walk',
      Array.from({ length: 4 }, () => ({ x: 0, y: 0, w: 1, h: 1 })),
      false
    );
    animator.currentAnimation = 'walk';
    animator.currentFrame = 2;
    animator.frameDuration = 100;
    animator.frameTimer = 50;
    animator.isPlaying = false;
    expect(mirrorAnimationFrameIndex(animator, 8)).toBe(5);
    animator.currentFrame = 3;
    animator.frameTimer = 100;
    expect(mirrorAnimationFrameIndex(animator, 8)).toBe(7);
    animator.frameDuration = 0;
    expect(mirrorAnimationFrameIndex(animator, 8)).toBe(6);
  });

  it('loads alternate directional artwork once and preserves the Actor and animator', async () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    actor.animSets.walk = { id: 'walk', up: 'back', down: 'front', left: null, right: 'side' };
    actor.state = 'walk';
    actor.direction = 'down';
    actor.spriteName = 'front';
    actor.baseWidth = 10;
    actor.baseHeight = 20;
    actor.animator = new Animator(actor);
    actor.animator.addAnimation(
      'walk',
      Array.from({ length: 4 }, () => ({ x: 0, y: 0, w: 10, h: 20 }))
    );
    actor.animator.currentAnimation = 'walk';
    actor.animator.currentFrame = 2;
    actor.animator.frameTimer = 50;
    actor.animator.frameDuration = 100;
    const image = {} as HTMLImageElement;
    const load = vi
      .fn()
      .mockResolvedValue({ image, json: { x: 2, y: 3, width: 20, height: 30, frames: 8 } });
    fixture.game.assets.loadSprite = load;
    const before = {
      direction: actor.direction,
      spriteName: actor.spriteName,
      frame: actor.animator.currentFrame,
      timer: actor.animator.frameTimer,
    };
    const visuals = new MirrorActorVisuals();

    expect(visuals.resolve(actor, 'left')).toBeNull();
    await Promise.resolve();
    const result = visuals.resolve(actor, 'left');
    expect(result).toMatchObject({
      image,
      flipX: true,
      widthScale: 2,
      heightScale: 1.5,
      frame: { x: 2, y: 153, w: 20, h: 30 },
    });
    expect(load).toHaveBeenCalledTimes(1);
    actor.animSets.custom = { ...actor.animSets.walk, id: 'custom' };
    actor.overrideAnimSet = 'custom';
    actor.animator.addAnimation(
      'custom',
      Array.from({ length: 5 }, () => ({
        x: 0,
        y: 0,
        w: 10,
        h: 20,
      }))
    );
    actor.animator.currentAnimation = 'custom';
    expect(visuals.resolve(actor, 'left')?.frame.y).toBe(123);
    expect({
      direction: actor.direction,
      spriteName: actor.spriteName,
      frame: actor.animator.currentFrame,
      timer: actor.animator.frameTimer,
    }).toEqual(before);
  });

  it('uses the exact current frame for the current asset and keeps failed alternate loads deterministic', async () => {
    const fixture = createSceneFixture();
    const actor = fixture.addPlayer();
    actor.animSets.idle = { id: 'idle', up: 'missing', down: 'front', left: null, right: null };
    actor.spriteName = 'front.json';
    actor.image = {} as HTMLImageElement;
    actor.animator = new Animator(actor);
    const frame = { x: 2, y: 3, w: 10, h: 20 };
    actor.animator.addAnimation('custom', [frame], false);
    actor.animator.currentAnimation = 'custom';
    const load = vi.fn().mockRejectedValue(new Error('missing asset'));
    fixture.game.assets.loadSprite = load;
    const visuals = new MirrorActorVisuals();

    expect(visuals.resolve(actor, 'down')).toMatchObject({
      image: actor.image,
      frame,
      flipX: false,
    });
    expect(visuals.resolve(actor, 'up')).toBeNull();
    await Promise.resolve();
    await Promise.resolve();
    expect(visuals.resolve(actor, 'up')).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
