import { Entity } from '../entities/Entity';
import { QuadObject, type QuadPoint } from '../entities/QuadObject';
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

/** Renders reflected source commands without changing entities, animators, or camera state. */
export class MirrorSourceRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;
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
      if (!source || source.disabled || source.visible === false || !validCorners(command.corners))
        continue;
      const values = resolvedVisuals.get(source) ?? getSourceVisuals(source);
      if (!validVisuals(values) || values.opacity <= 0) continue;
      scratch.save();
      try {
        this.clearScratch(scratch, transform, command);
        if (!this.drawSource(scratch, command)) continue;
      } finally {
        scratch.restore();
      }
      target.save();
      try {
        target.globalAlpha = values.opacity;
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
