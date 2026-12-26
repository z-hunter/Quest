import { describe, expect, it } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { SceneRenderer } from '../../src/graphics/SceneRenderer';
import { ThreeDParallaxSystem } from '../../src/systems/ThreeDParallaxSystem';
import {
  projectCanvasParallaxPoint,
  toVisualPosition,
  unprojectCanvasParallaxPoint,
} from '../../src/utils/Parallax';
import { createSceneFixture } from '../fixtures/sceneFactory';

type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };

function createTransformContext() {
  const canvas = { width: 640, height: 360 };
  let matrix: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack: Matrix[] = [];
  const draws: Array<{ source: CanvasImageSource; args: number[]; matrix: Matrix }> = [];
  const context = {
    canvas,
    filter: 'none',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    lineDashOffset: 0,
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    shadowBlur: 0,
    shadowColor: 'rgba(0, 0, 0, 0)',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save() {
      stack.push({ ...matrix });
    },
    restore() {
      matrix = stack.pop()!;
    },
    translate(x: number, y: number) {
      matrix = {
        ...matrix,
        e: matrix.a * x + matrix.c * y + matrix.e,
        f: matrix.b * x + matrix.d * y + matrix.f,
      };
    },
    scale(x: number, y: number) {
      matrix = { ...matrix, a: matrix.a * x, b: matrix.b * x, c: matrix.c * y, d: matrix.d * y };
    },
    setTransform(a: number, b: number, c: number, d: number, e: number, f: number) {
      matrix = { a, b, c, d, e, f };
    },
    getTransform() {
      return { ...matrix };
    },
    getLineDash: () => [],
    setLineDash: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    rect: () => {},
    clip: () => {},
    fill: () => {},
    fillRect: () => {},
    stroke: () => {},
    strokeRect: () => {},
    clearRect: () => {},
    transform: () => {},
    drawImage(source: CanvasImageSource, ...args: number[]) {
      draws.push({ source, args, matrix: { ...matrix } });
    },
  } as unknown as CanvasRenderingContext2D;
  return { context, draws };
}

function anchorAtEntityFeet(draw: { args: number[]; matrix: Matrix }) {
  const renderedHeight = draw.args[3];
  return {
    x: draw.matrix.e + draw.matrix.c * (renderedHeight / 2),
    y: draw.matrix.f + draw.matrix.d * (renderedHeight / 2),
  };
}

describe('Entity canvas projection', () => {
  it.each([0.5, 1, 2])('round-trips the rendered Entity anchor at P=%s', (p) => {
    const fixture = createSceneFixture();
    fixture.scene.camera = { x: 23, y: 11, zoom: 2 };
    const entity = fixture.addEntity('projected');
    entity.x = 80;
    entity.y = 40;
    entity.width = 20;
    entity.height = 30;
    entity.parallax = p;
    entity.dynamicCanvasSource = { width: 8, height: 8 } as HTMLCanvasElement;
    const { context, draws } = createTransformContext();

    new SceneRenderer(fixture.game).render(context, fixture.scene);

    const draw = draws.find(({ source }) => source === entity.dynamicCanvasSource)!;
    const renderedSize = entity.getRenderedSize();
    expect(draw.args).toEqual([
      -renderedSize.width / 2,
      -renderedSize.height / 2,
      renderedSize.width,
      renderedSize.height,
    ]);
    const anchor = anchorAtEntityFeet(draw);
    const center = { x: context.canvas.width / 2, y: context.canvas.height / 2 };
    const visual = toVisualPosition(entity, fixture.scene.camera, p);
    expect(anchor.x).toBeCloseTo(
      center.x + fixture.scene.camera.zoom * (visual.x - fixture.scene.camera.x)
    );
    expect(anchor.y).toBeCloseTo(
      center.y + fixture.scene.camera.zoom * (visual.y - fixture.scene.camera.y)
    );

    const reconstructed = unprojectCanvasParallaxPoint(
      { ...anchor, p },
      center,
      fixture.scene.camera.zoom
    );
    expect(reconstructed).not.toBeNull();
    const roundTrip = projectCanvasParallaxPoint(reconstructed!, center, fixture.scene.camera.zoom);
    expect(roundTrip?.x).toBeCloseTo(anchor.x);
    expect(roundTrip?.y).toBeCloseTo(anchor.y);
  });

  it('uses the bound Quad surface zoom scale for Entity draw size and anchor projection', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera = { x: 14, y: 8, zoom: 2 };
    const floor = new QuadObject(fixture.game, 'surface');
    floor.vertices = [
      { x: 0, y: 0, p: 0.5 },
      { x: 100, y: 0, p: 0.5 },
      { x: 100, y: 100, p: 0.5 },
      { x: 0, y: 100, p: 0.5 },
    ];
    floor.components = [{ type: '3d-parallax' }];
    fixture.scene.addEntity(floor);

    const entity = fixture.addEntity('bound');
    entity.x = 50;
    entity.y = 50;
    entity.width = 24;
    entity.height = 36;
    entity.dynamicCanvasSource = { width: 8, height: 8 } as HTMLCanvasElement;
    entity.spatial = { parentNodeId: floor.name, relation: 'on' };
    ThreeDParallaxSystem.update(floor, { type: '3d-parallax' });

    const binding = (entity as any).__surfaceParallaxBinding;
    expect(binding).toBeDefined();
    const surfaceScale = floor.getSurfaceZoomScale(binding.v);
    expect(surfaceScale).not.toBeCloseTo(1);
    const renderedSize = entity.getRenderedSize();
    expect(renderedSize.width).toBeCloseTo(entity.width * surfaceScale);
    expect(renderedSize.height).toBeCloseTo(entity.height * surfaceScale);

    const { context, draws } = createTransformContext();
    new SceneRenderer(fixture.game).render(context, fixture.scene);
    const draw = draws.find(({ source }) => source === entity.dynamicCanvasSource)!;
    expect(draw.args[2]).toBeCloseTo(renderedSize.width);
    expect(draw.args[3]).toBeCloseTo(renderedSize.height);

    const anchor = anchorAtEntityFeet(draw);
    const center = { x: context.canvas.width / 2, y: context.canvas.height / 2 };
    const visual = toVisualPosition(entity, fixture.scene.camera, entity.parallax);
    expect(anchor.x).toBeCloseTo(
      center.x + fixture.scene.camera.zoom * (visual.x - fixture.scene.camera.x)
    );
    expect(anchor.y).toBeCloseTo(
      center.y + fixture.scene.camera.zoom * (visual.y - fixture.scene.camera.y)
    );
    const reconstructed = unprojectCanvasParallaxPoint(
      { ...anchor, p: entity.parallax },
      center,
      fixture.scene.camera.zoom
    );
    expect(reconstructed).not.toBeNull();
    const roundTrip = projectCanvasParallaxPoint(reconstructed!, center, fixture.scene.camera.zoom);
    expect(roundTrip?.x).toBeCloseTo(anchor.x);
    expect(roundTrip?.y).toBeCloseTo(anchor.y);
  });
});
