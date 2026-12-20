import { describe, expect, it } from 'vitest';
import { getMirrorActorDirection } from '../../src/graphics/MirrorActorDirection';
import { resolveActorSprite, type AnimationSet } from '../../src/entities/Actor';

describe('getMirrorActorDirection', () => {
  const observer = { x: 4, y: 0, z: 12 };
  it('selects semantic directions from the reflected view basis', () => {
    const anchor = { x: 0, y: 0, z: 0 };
    expect(getMirrorActorDirection({ x: 0, y: 0, z: -1 }, anchor, observer)).toBe('up');
    expect(getMirrorActorDirection({ x: 0, y: 0, z: 1 }, anchor, observer)).toBe('down');
    expect(getMirrorActorDirection({ x: 1, y: 0, z: 0 }, anchor, observer)).toBe('left');
    expect(getMirrorActorDirection({ x: -1, y: 0, z: 0 }, anchor, observer)).toBe('right');
  });
  it('can select screen-mirrored side artwork without changing front/back', () => {
    const anchor = { x: 0, y: 0, z: 0 };
    expect(
      getMirrorActorDirection({ x: 1, y: 0, z: 0 }, anchor, { x: 0, y: 0, z: 4 }, 'mirroredScreen')
    ).toBe('right');
    expect(
      getMirrorActorDirection({ x: 0, y: 0, z: 1 }, anchor, { x: 0, y: 0, z: 4 }, 'mirroredScreen')
    ).toBe('down');
  });
  it('cameraObserver preserves the Actor heading, including when geometric reflection would show its back', () => {
    const anchor = { x: 0, y: 0, z: 0 };
    const mirrorBehind = { x: 0, y: 0, z: 4 };
    expect(getMirrorActorDirection({ x: 0, y: 0, z: -1 }, anchor, mirrorBehind)).toBe('up');
    expect(
      getMirrorActorDirection(
        { x: 0, y: 0, z: -1 },
        anchor,
        mirrorBehind,
        'observer',
        'cameraObserver'
      )
    ).toBe('down');
    expect(
      getMirrorActorDirection(
        { x: 1, y: 0, z: 0 },
        anchor,
        mirrorBehind,
        'mirroredScreen',
        'cameraObserver'
      )
    ).toBe('right');
  });
  it('apertureObserver tracks the DOWN, profile, UP progression with a configurable side window', () => {
    const anchor = { x: 0, y: 0, z: 0 };
    const down = { x: 0, y: 0, z: -1 };
    expect(
      getMirrorActorDirection(
        down,
        anchor,
        { x: 0, y: 0, z: -4 },
        'observer',
        'apertureObserver',
        10
      )
    ).toBe('down');
    expect(
      getMirrorActorDirection(
        down,
        anchor,
        { x: 4, y: 0, z: 0 },
        'observer',
        'apertureObserver',
        10
      )
    ).toBe('left');
    expect(
      getMirrorActorDirection(
        down,
        anchor,
        { x: 0, y: 0, z: 4 },
        'observer',
        'apertureObserver',
        10
      )
    ).toBe('up');
    expect(
      getMirrorActorDirection(
        down,
        anchor,
        { x: 4, y: 0, z: 1 },
        'observer',
        'apertureObserver',
        10
      )
    ).toBe('up');
    expect(
      getMirrorActorDirection(
        down,
        anchor,
        { x: 4, y: 0, z: 1 },
        'observer',
        'apertureObserver',
        45
      )
    ).toBe('left');
  });
  it('matches the specified side-to-back fixture as the anchor moves', () => {
    const heading = { x: 0, y: 0, z: -1 };
    expect(getMirrorActorDirection(heading, { x: -3, y: 0, z: 7 }, observer)).toBe('left');
    expect(getMirrorActorDirection(heading, { x: -3, y: 0, z: 2 }, observer)).toBe('up');
  });
  it('uses a stable down fallback for a degenerate horizontal view', () => {
    expect(
      getMirrorActorDirection({ x: 0, y: 0, z: -1 }, { x: 1, y: 0, z: 1 }, { x: 1, y: 4, z: 1 })
    ).toBe('down');
  });
});

describe('resolveActorSprite', () => {
  const walk: AnimationSet = {
    id: 'walk',
    up: 'walk-up',
    down: null,
    left: null,
    right: 'walk-right',
  };
  const idle: AnimationSet = {
    id: 'idle',
    up: null,
    down: 'idle-down',
    left: 'idle-left',
    right: null,
  };

  it('prefers the current set, mirrors opposite sides once and falls back to idle', () => {
    expect(resolveActorSprite(walk, idle, 'up')).toEqual({ spriteName: 'walk-up', flipX: false });
    expect(resolveActorSprite(walk, idle, 'left')).toEqual({
      spriteName: 'walk-right',
      flipX: true,
    });
    expect(resolveActorSprite(walk, idle, 'down')).toEqual({
      spriteName: 'idle-down',
      flipX: false,
    });
    expect(resolveActorSprite(idle, undefined, 'right')).toEqual({
      spriteName: 'idle-left',
      flipX: true,
    });
    expect(resolveActorSprite(idle, undefined, 'up').spriteName).toBeNull();
  });
});
