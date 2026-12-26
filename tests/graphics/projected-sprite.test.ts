import { describe, expect, it, vi } from 'vitest';
import { drawProjectedSprite } from '../../src/graphics/ProjectedSprite';

function createContext() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    transform: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe('drawProjectedSprite', () => {
  it('maps an asymmetric source frame into the supplied corners and applies fallback flips', () => {
    const image = { width: 128, height: 96 } as HTMLImageElement;
    const frame = { x: 7, y: 11, w: 37, h: 19 };
    const corners = [
      { x: 20, y: 30 },
      { x: 142, y: 41 },
      { x: 119, y: 117 },
      { x: 31, y: 105 },
    ] as const;
    const cornersBefore = corners.map((corner) => ({ ...corner }));
    const frameBefore = { ...frame };
    const baseCtx = createContext();
    const flipCtx = createContext();

    expect(drawProjectedSprite({ image, frame, corners, ctx: baseCtx })).toBe(true);
    expect(
      drawProjectedSprite({ image, frame, corners, ctx: flipCtx, flipX: true, flipY: true })
    ).toBe(true);

    expect(baseCtx.clip).toHaveBeenCalled();
    expect(baseCtx.moveTo).toHaveBeenCalledWith(corners[0].x, corners[0].y);
    expect(baseCtx.lineTo).toHaveBeenCalledWith(corners[1].x, corners[1].y);
    expect(baseCtx.lineTo).toHaveBeenCalledWith(corners[2].x, corners[2].y);
    expect(baseCtx.lineTo).toHaveBeenCalledWith(corners[3].x, corners[3].y);
    expect(baseCtx.drawImage).toHaveBeenCalled();
    expect(baseCtx.drawImage.mock.calls[0]).toEqual([
      image,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      0,
      0,
      frame.w,
      frame.h,
    ]);
    expect(flipCtx.drawImage).toHaveBeenCalled();
    expect(flipCtx.transform.mock.calls[0]).not.toEqual(baseCtx.transform.mock.calls[0]);
    expect(frame).toEqual(frameBefore);
    expect(corners).toEqual(cornersBefore);
  });

  it('rejects invalid frames and invalid destination geometry without drawing', () => {
    const image = { width: 64, height: 64 } as HTMLImageElement;
    const ctx = createContext();
    const validCorners = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 40 },
      { x: 0, y: 40 },
    ] as const;
    const nonFiniteCorners = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: Number.NaN, y: 40 },
      { x: 0, y: 40 },
    ] as const;
    const crossedCorners = [
      { x: 0, y: 0 },
      { x: 40, y: 40 },
      { x: 40, y: 0 },
      { x: 0, y: 40 },
    ] as const;

    expect(
      drawProjectedSprite({
        image,
        frame: { x: 0, y: 0, w: 0, h: 12 },
        corners: validCorners,
        ctx,
      })
    ).toBe(false);
    expect(
      drawProjectedSprite({
        image,
        frame: { x: 0, y: 0, w: 16, h: 16 },
        corners: nonFiniteCorners,
        ctx,
      })
    ).toBe(false);
    expect(
      drawProjectedSprite({
        image,
        frame: { x: 0, y: 0, w: 16, h: 16 },
        corners: crossedCorners,
        ctx,
      })
    ).toBe(false);
    expect(ctx.drawImage).not.toHaveBeenCalled();
    expect(ctx.save).not.toHaveBeenCalled();
  });
});
