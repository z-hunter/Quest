import { expect, it, vi } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { createSceneFixture } from '../fixtures/sceneFactory';

it('preserves screen-space grid width in a mirror pass at nonunit zoom', () => {
  const { game, scene } = createSceneFixture();
  scene.camera.zoom = 2;
  const quad = new QuadObject(game, 'grid');
  quad.isGrid = true;
  quad.lineWidth = 6;
  scene.addEntity(quad);
  const widths: number[] = [];
  const ctx = {
    canvas: { width: 800, height: 600 },
    lineWidth: 0,
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(() => widths.push(ctx.lineWidth)),
  } as unknown as CanvasRenderingContext2D;
  quad.render(ctx, { pass: 'overlay', skipViewportCulling: true, lineWidthScale: 2 });
  expect(widths.length).toBeGreaterThan(0);
  expect(widths.every((width) => width === 6)).toBe(true);
});
