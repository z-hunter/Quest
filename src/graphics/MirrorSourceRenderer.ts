import { Entity } from '../entities/Entity';
import { drawTexturedTriangle, QuadObject, type QuadPoint } from '../entities/QuadObject';
import type { VisualValues } from '../systems/VisualModTypes';
import type { MirrorDrawCommand } from './MirrorCommands';
import { drawProjectedSprite, type ProjectedSpriteFrame } from './ProjectedSprite';
import { createCanvasFilter } from './CanvasVisuals';

const NEUTRAL_VISUALS: VisualValues = {
  opacity: 1,
  blur: 0,
  brightness: 1,
  saturation: 1,
  contrast: 1,
  hueShift: 0,
};
const MAX_SPRITE_FRAMES = 16;
const MAX_SPRITE_FRAME_PIXELS = 256 * 1024;
const LOCAL_FRAME = { x: 0, y: 0 };
const MAX_MATERIAL_PIXELS = 1024 * 1024;
const MAX_CLIPPED_MESH_DEPTH = 5;
const MAX_CLIPPED_TRIANGLES = 2048;
const MAX_CLIPPED_DEPTH_RATIO = 1.08;

/** Renders reflected source commands without changing entities, animators, or camera state. */
export class MirrorSourceRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private materialCanvas: HTMLCanvasElement | null = null;
  private readonly spriteFrames: Array<{
    image: HTMLImageElement;
    src: string;
    key: string;
    canvas: HTMLCanvasElement;
  }> = [];

  private readonly createCanvas: () => HTMLCanvasElement;

  constructor(createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')) {
    this.createCanvas = createCanvas;
  }

  render(
    target: CanvasRenderingContext2D,
    commands: readonly MirrorDrawCommand[],
    resolvedVisuals: ReadonlyMap<Entity, VisualValues>
  ): void {
    if (!target?.canvas || !Array.isArray(commands) || commands.length === 0) return;
    const scratch = this.ensureScratch(target.canvas.width, target.canvas.height);
    if (!scratch) return;
    const transform = typeof target.getTransform === 'function' ? target.getTransform() : null;
    if (
      !transform ||
      ![transform.a, transform.b, transform.c, transform.d, transform.e, transform.f].every(
        Number.isFinite
      )
    )
      return;

    for (const command of commands) {
      const source = command?.source;
      if (
        !source ||
        source.disabled ||
        source.visible === false ||
        (command.clippedMesh ? !validMesh(command.clippedMesh) : !validCorners(command.corners))
      )
        continue;
      const values = resolvedVisuals.get(source) ?? getSourceVisuals(source);
      const distanceOpacity = command.distanceOpacity ?? 1;
      if (
        !validVisuals(values) ||
        values.opacity <= 0 ||
        !Number.isFinite(distanceOpacity) ||
        distanceOpacity <= 0
      )
        continue;
      scratch.save();
      try {
        this.clearScratch(scratch, transform, command);
        if (!this.drawSource(scratch, command)) continue;
      } finally {
        scratch.restore();
      }
      target.save();
      try {
        target.globalAlpha = values.opacity * Math.max(0, Math.min(1, distanceOpacity));
        target.globalCompositeOperation = source.blendMode ?? 'source-over';
        target.filter =
          createCanvasFilter(
            values.blur,
            values.brightness,
            values.saturation,
            values.contrast,
            values.hueShift,
            Math.hypot(transform.a, transform.b)
          ) || 'none';
        target.setTransform(1, 0, 0, 1, 0, 0);
        target.drawImage(scratch.canvas, 0, 0);
      } finally {
        target.restore();
      }
    }
  }

  private ensureScratch(width: number, height: number): CanvasRenderingContext2D | null {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
      return null;
    if (!this.canvas) this.canvas = this.createCanvas();
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.context = null;
    }
    this.context ??= this.canvas.getContext('2d');
    return this.context;
  }

  private clearScratch(
    scratch: CanvasRenderingContext2D,
    transform: DOMMatrix,
    command: MirrorDrawCommand
  ): void {
    const canvas = scratch.canvas;
    scratch.save();
    scratch.setTransform(1, 0, 0, 1, 0, 0);
    scratch.clearRect(0, 0, canvas.width, canvas.height);
    scratch.restore();
    scratch.setTransform(
      transform.a,
      transform.b,
      transform.c,
      transform.d,
      transform.e,
      transform.f
    );
    scratch.globalAlpha = 1;
    scratch.globalCompositeOperation = 'source-over';
    scratch.filter = 'none';
    scratch.beginPath();
    const outline = command.clip ?? command.corners.map(({ screen }) => screen);
    outline.forEach((screen, index) => {
      if (index === 0) scratch.moveTo(screen.x, screen.y);
      else scratch.lineTo(screen.x, screen.y);
    });
    scratch.closePath();
    scratch.clip();
  }

  private drawSource(scratch: CanvasRenderingContext2D, command: MirrorDrawCommand): boolean {
    const source = command.source;
    if (source instanceof QuadObject) {
      if (command.clippedMesh)
        return this.drawClippedQuadMesh(scratch, source, command.clippedMesh);
      source.render(scratch, {
        screenVertices: command.corners.map(({ screen }) => screen as QuadPoint),
        skipViewportCulling: true,
        lineWidthScale: source.scene?.camera?.zoom ?? 1,
        skipFilters: true,
        opacity: 1,
        blendMode: 'source-over',
        visualMods: NEUTRAL_VISUALS,
      });
      return true;
    }

    const visual = command.actorVisual;
    const canvas = visual ? null : source.getDynamicCanvasSource();
    const frame =
      visual?.frame ?? (canvas ? undefined : (source.animator?.getCurrentFrame() ?? undefined));
    const image = visual?.image ?? canvas ?? source.image;
    if (
      image &&
      (visual ||
        canvas ||
        (source.image?.complete && source.image.naturalWidth > 0 && source.image.naturalHeight > 0))
    ) {
      const imageFrame = frame ?? {
        x: 0,
        y: 0,
        w: canvas?.width ?? source.image!.naturalWidth,
        h: canvas?.height ?? source.image!.naturalHeight,
      };
      const cropped = canvas ? null : this.getSpriteFrame(image as HTMLImageElement, imageFrame);
      if (
        drawProjectedSprite({
          image: cropped ?? image,
          frame: cropped ? { ...imageFrame, ...LOCAL_FRAME } : imageFrame,
          corners: command.corners.map(({ screen }) => screen as QuadPoint) as [
            QuadPoint,
            QuadPoint,
            QuadPoint,
            QuadPoint,
          ],
          ctx: scratch,
          flipX: visual?.flipX ?? source.flipX,
          flipY: source.flipY,
        })
      )
        return true;
    }

    if (!source.filled) return false;
    scratch.fillStyle = source.color;
    scratch.beginPath();
    command.corners.forEach(({ screen }, index) => {
      if (index === 0) scratch.moveTo(screen.x, screen.y);
      else scratch.lineTo(screen.x, screen.y);
    });
    scratch.closePath();
    scratch.fill();
    return true;
  }

  private drawClippedQuadMesh(
    scratch: CanvasRenderingContext2D,
    source: QuadObject,
    vertices: NonNullable<MirrorDrawCommand['clippedMesh']>
  ): boolean {
    const material = this.getClippedQuadMaterial(source);
    if (!material) return false;
    const matrix = scratch.getTransform();
    const screenScale = Math.max(
      Math.hypot(matrix.a, matrix.b),
      Math.hypot(matrix.c, matrix.d),
      1e-6
    );
    const pixelOverlap = 1.25 / screenScale;
    const drawTriangle = (
      a: (typeof vertices)[number],
      b: (typeof vertices)[number],
      c: (typeof vertices)[number],
      level: number,
      triangleBudget: number
    ) => {
      const minDepth = Math.min(a.depth, b.depth, c.depth);
      const maxDepth = Math.max(a.depth, b.depth, c.depth);
      if (
        level < MAX_CLIPPED_MESH_DEPTH &&
        minDepth > 0 &&
        maxDepth / minDepth > MAX_CLIPPED_DEPTH_RATIO &&
        triangleBudget >= 4
      ) {
        const ab = midpoint(a, b);
        const bc = midpoint(b, c);
        const ca = midpoint(c, a);
        const childBudget = Math.floor(triangleBudget / 4);
        drawTriangle(a, ab, ca, level + 1, childBudget);
        drawTriangle(ab, b, bc, level + 1, childBudget);
        drawTriangle(ca, bc, c, level + 1, childBudget);
        drawTriangle(ab, bc, ca, level + 1, childBudget);
        return;
      }
      drawTexturedTriangle(
        scratch,
        material,
        { x: 0, y: 0, w: material.width, h: material.height },
        a.screen as QuadPoint,
        b.screen as QuadPoint,
        c.screen as QuadPoint,
        { x: a.u, y: a.v },
        { x: b.u, y: b.v },
        { x: c.u, y: c.v },
        pixelOverlap
      );
    };
    const rootTriangles = vertices.length - 2;
    const rootBudget = Math.max(1, Math.floor(MAX_CLIPPED_TRIANGLES / rootTriangles));
    for (let index = 1; index < vertices.length - 1; index++) {
      drawTriangle(vertices[0], vertices[index], vertices[index + 1], 0, rootBudget);
    }
    return true;
  }

  /** Renders the Quad's material into UV space, preserving its existing material settings. */
  private getClippedQuadMaterial(source: QuadObject): HTMLCanvasElement | null {
    // The clipped-only path uses physical perspective subdivision because the
    // original four-corner screen-space perspective blend crosses the camera horizon.
    const dynamic = source.getDynamicCanvasSource();
    const frame = dynamic
      ? { x: 0, y: 0, w: dynamic.width, h: dynamic.height }
      : (source.animator?.getCurrentFrame() ??
        (source.image
          ? { x: 0, y: 0, w: source.image.naturalWidth, h: source.image.naturalHeight }
          : null));
    const frameWidth = Number.isFinite(frame?.w) && frame!.w > 0 ? Math.ceil(frame!.w) : 256;
    const frameHeight = Number.isFinite(frame?.h) && frame!.h > 0 ? Math.ceil(frame!.h) : 256;
    const areaScale = Math.min(1, Math.sqrt(MAX_MATERIAL_PIXELS / (frameWidth * frameHeight)));
    const width = Math.max(1, Math.floor(frameWidth * areaScale));
    const height = Math.max(1, Math.floor(frameHeight * areaScale));
    if (!this.materialCanvas) this.materialCanvas = this.createCanvas();
    const canvas = this.materialCanvas;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    source.render(context, {
      screenVertices: [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: height },
        { x: 0, y: height },
      ],
      skipViewportCulling: true,
      lineWidthScale: source.scene?.camera?.zoom ?? 1,
      skipFilters: true,
      opacity: 1,
      blendMode: 'source-over',
      visualMods: NEUTRAL_VISUALS,
    });
    return canvas;
  }

  private getSpriteFrame(
    image: HTMLImageElement,
    frame: ProjectedSpriteFrame
  ): HTMLCanvasElement | null {
    const { x, y, w, h } = frame;
    const { naturalWidth, naturalHeight, currentSrc } = image;
    if (
      !image.complete ||
      ![x, y, w, h].every(Number.isInteger) ||
      x < 0 ||
      y < 0 ||
      w <= 0 ||
      h <= 0 ||
      w * h > MAX_SPRITE_FRAME_PIXELS ||
      x + w > naturalWidth ||
      y + h > naturalHeight ||
      (w === naturalWidth && h === naturalHeight)
    )
      return null;

    const key = `${x},${y},${w},${h}`;
    const index = this.spriteFrames.findIndex(
      (entry) => entry.image === image && entry.src === currentSrc && entry.key === key
    );
    if (index >= 0) {
      const [entry] = this.spriteFrames.splice(index, 1);
      this.spriteFrames.push(entry);
      return entry.canvas;
    }

    // Clip the small frame in the mesh instead of repeatedly sampling an entire atlas.
    const canvas = this.createCanvas();
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h);
    if (this.spriteFrames.length >= MAX_SPRITE_FRAMES) this.spriteFrames.shift();
    this.spriteFrames.push({ image, src: currentSrc, key, canvas });
    return canvas;
  }
}

function midpoint<
  T extends {
    screen: { x: number; y: number };
    u: number;
    v: number;
    depth: number;
  },
>(a: T, b: T): T {
  const depth = (a.depth + b.depth) / 2;
  return {
    screen: {
      x: (a.screen.x * a.depth + b.screen.x * b.depth) / (a.depth + b.depth),
      y: (a.screen.y * a.depth + b.screen.y * b.depth) / (a.depth + b.depth),
    },
    u: (a.u + b.u) / 2,
    v: (a.v + b.v) / 2,
    depth,
  } as T;
}

function getSourceVisuals(source: Entity): VisualValues {
  return {
    ...NEUTRAL_VISUALS,
    opacity: source.runtimeOpacity ?? source.opacity,
    blur: source.blur,
    brightness: source.brightness,
    saturation: source.saturation,
    contrast: source.contrast,
    hueShift: source.hueShift,
  };
}

function validVisuals(values: VisualValues): boolean {
  return Object.values(values).every(Number.isFinite);
}

function validCorners(corners: MirrorDrawCommand['corners']): boolean {
  return (
    Array.isArray(corners) &&
    corners.length === 4 &&
    corners.every(({ screen }) => screen && Number.isFinite(screen.x) && Number.isFinite(screen.y))
  );
}

function validMesh(mesh: NonNullable<MirrorDrawCommand['clippedMesh']>): boolean {
  return (
    Array.isArray(mesh) &&
    mesh.length >= 3 &&
    mesh.every(
      ({ screen, u, v, depth }) =>
        screen && [screen.x, screen.y, u, v, depth].every(Number.isFinite) && depth > 0
    )
  );
}
