import type { QuadHomography, QuadObject, QuadPoint } from '../entities/QuadObject';

interface RasterOptions {
  source: HTMLImageElement | HTMLCanvasElement;
  frame: { x: number; y: number; w: number; h: number };
  homography: QuadHomography;
  perspectiveAmount?: number;
  screenVerts: readonly QuadPoint[];
  coverageVerts?: readonly QuadPoint[];
  opaqueOnly?: boolean;
  width: number;
  height: number;
  repeatsX: number;
  repeatsY: number;
  flipX: boolean;
  flipY: boolean;
  textureRotation?: number;
  separateFiltering?: boolean;
  farBlurStart?: number;
  farBlur?: number;
  cache?: { rasters: Box3DFrameRasters; face: QuadObject };
  retained?: { cache: QuadRasterCache; sourceKey: string };
}

// Keep only the previous and current render's visible textures. The placement,
// clipping, opacity and compositing are still applied on every draw.
export class QuadRasterCache {
  private readonly entries = new Map<string, { image: ImageData; frame: number }>();
  private bytes = 0;
  private frame = 0;
  private camera?: { x: number; y: number; zoom: number };

  beginFrame({ x, y, zoom }: { x: number; y: number; zoom: number }): boolean {
    const last = this.camera;
    if (!last || last.x !== x || last.y !== y || last.zoom !== zoom) {
      this.camera = { x, y, zoom };
      this.entries.clear();
      this.bytes = 0;
      return false;
    }
    for (const [key, entry] of this.entries) {
      if (entry.frame !== this.frame) {
        this.bytes -= entry.image.data.byteLength;
        this.entries.delete(key);
      }
    }
    this.frame++;
    return true;
  }

  get(key: string) {
    const entry = this.entries.get(key);
    if (entry) entry.frame = this.frame;
    return entry?.image;
  }

  store(key: string, image: ImageData): boolean {
    const size = image.data.byteLength;
    if (this.entries.size >= 64 || this.bytes + size > 4 * 1024 * 1024) return false;
    this.entries.set(key, { image, frame: this.frame });
    this.bytes += size;
    return true;
  }
}

function rasterKey(options: RasterOptions): string | null {
  const { retained, frame, homography, screenVerts, coverageVerts } = options;
  if (!retained || options.opaqueOnly) return null;
  const { a, b, c, d, e, f, g, h } = homography;
  return [
    retained.sourceKey,
    frame.x,
    frame.y,
    frame.w,
    frame.h,
    options.width,
    options.height,
    a,
    b,
    c,
    d,
    e,
    f,
    g,
    h,
    options.perspectiveAmount,
    options.repeatsX,
    options.repeatsY,
    options.flipX,
    options.flipY,
    options.textureRotation,
    options.separateFiltering,
    options.farBlurStart,
    options.farBlur,
    ...screenVerts.flatMap((p) => [p.x, p.y]),
    ...(coverageVerts?.flatMap((p) => [p.x, p.y]) ?? []),
  ].join('|');
}

// BSP clips differ, but a managed face has one projection and texture per scene render.
// Keep the original scratch canvas for every draw: separate canvases can change GPU clip blending.
export class Box3DFrameRasters {
  private readonly faces = new Map<QuadObject, ImageData>();
  private readonly buffers: ImageData[] = [];

  beginFrame(): void {
    this.buffers.length = this.faces.size;
    this.faces.clear();
  }

  get(face: QuadObject) {
    return this.faces.get(face);
  }

  acquire(ctx: CanvasRenderingContext2D, width: number, height: number) {
    // At most eight 512 x 512 pixel equivalents (8 MiB RGBA) per renderer.
    const index = this.faces.size;
    if (index >= 8 || width * height > 512 * 512) return null;
    return (this.buffers[index] = getBuffer(ctx, this.buffers[index], width, height));
  }

  set(face: QuadObject, buffer: ImageData): void {
    this.faces.set(face, buffer);
  }
}

let outputCanvas: HTMLCanvasElement | undefined;
let scratch: ImageData | undefined;
let sourceCanvas: HTMLCanvasElement | undefined;

function getBuffer(
  ctx: CanvasRenderingContext2D,
  buffer: ImageData | undefined,
  width: number,
  height: number
) {
  return buffer?.width === width && buffer.height === height
    ? buffer
    : ctx.createImageData(width, height);
}

function invertGridAxis(
  start: QuadPoint,
  startEnd: QuadPoint,
  end: QuadPoint,
  endEnd: QuadPoint,
  startWeight: number,
  endWeight: number,
  amount: number
) {
  const steps = 256;
  const lines = new Float64Array((steps + 1) * 3);
  const direction = Math.sign(
    (end.x - start.x) * (startEnd.y - start.y) - (end.y - start.y) * (startEnd.x - start.x)
  );
  const edgeT = (t: number, weight: number) =>
    t + amount * ((t * weight) / (1 + t * (weight - 1)) - t);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = edgeT(t, startWeight);
    const e = edgeT(t, endWeight);
    const ax = start.x + (startEnd.x - start.x) * s;
    const ay = start.y + (startEnd.y - start.y) * s;
    const bx = end.x + (endEnd.x - end.x) * e;
    const by = end.y + (endEnd.y - end.y) * e;
    const inverseLength = direction / Math.hypot(bx - ax, by - ay);
    const index = i * 3;
    lines[index] = (ay - by) * inverseLength;
    lines[index + 1] = (bx - ax) * inverseLength;
    lines[index + 2] = -lines[index] * ax - lines[index + 1] * ay;
  }
  return (x: number, y: number) => {
    let low = 0;
    let high = steps;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      const i = mid * 3;
      if (lines[i] * x + lines[i + 1] * y + lines[i + 2] > 0) low = mid;
      else high = mid;
    }
    const a = low * 3;
    const b = high * 3;
    const before = Math.max(0, lines[a] * x + lines[a + 1] * y + lines[a + 2]);
    const after = Math.min(0, lines[b] * x + lines[b + 1] * y + lines[b + 2]);
    // shortcut: interpolate between tabulated grid lines until visible UV error requires more precision.
    return (low + (before === after ? 0 : before / (before - after))) / steps;
  };
}
type TextureLevel = { width: number; height: number; pixels: Uint32Array };
const sourceCache = new WeakMap<
  RasterOptions['source'],
  { key: string; levels: Map<string, TextureLevel> }
>();

function getSourceLevels(source: RasterOptions['source'], frame: RasterOptions['frame']) {
  const key = [
    'currentSrc' in source ? source.currentSrc : '',
    frame.x,
    frame.y,
    frame.w,
    frame.h,
  ].join('|');
  const cached = sourceCache.get(source);
  if (!cached && 'naturalWidth' in source) {
    source.addEventListener?.('load', () => sourceCache.delete(source), { once: true });
  }
  const cache = cached?.key === key ? cached : { key, levels: new Map<string, TextureLevel>() };
  if (!cached || cached.key !== key) sourceCache.set(source, cache);
  const canvas = (sourceCanvas ??= document.createElement('canvas'));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const getLevel = (mipU: number, mipV: number) => {
    const levelU = Math.max(0, Math.min(Math.floor(Math.log2(frame.w)), mipU));
    const levelV = Math.max(0, Math.min(Math.floor(Math.log2(frame.h)), mipV));
    const levelKey = `${levelU}|${levelV}`;
    const existing = cache.levels.get(levelKey);
    if (existing) return existing;
    const width = Math.max(1, Math.floor(frame.w / 2 ** levelU));
    const height = Math.max(1, Math.floor(frame.h / 2 ** levelV));
    try {
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, frame.x, frame.y, frame.w, frame.h, 0, 0, width, height);
      const level = {
        width,
        height,
        pixels: new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer),
      };
      cache.levels.set(levelKey, level);
      return level;
    } catch {
      // Replace the scratch canvas if the source tainted it.
      sourceCanvas = undefined;
      return null;
    }
  };
  return { getLevel };
}

export function rasterizeQuadTexture(options: RasterOptions) {
  const {
    source,
    frame,
    homography,
    perspectiveAmount = 1,
    screenVerts: points,
    coverageVerts = points,
    opaqueOnly = false,
    repeatsX,
    repeatsY,
    flipX,
    flipY,
    textureRotation = 0,
    separateFiltering = true,
    farBlurStart = 8,
    farBlur = 0,
  } = options;
  if (
    typeof document === 'undefined' ||
    !('naturalWidth' in source ? source.naturalWidth : source.width)
  )
    return null;
  const left = Math.max(0, Math.floor(Math.min(...coverageVerts.map((p) => p.x))));
  const top = Math.max(0, Math.floor(Math.min(...coverageVerts.map((p) => p.y))));
  const right = Math.min(options.width, Math.ceil(Math.max(...coverageVerts.map((p) => p.x))));
  const bottom = Math.min(options.height, Math.ceil(Math.max(...coverageVerts.map((p) => p.y))));
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return null;

  const canvas = (outputCanvas ??= document.createElement('canvas'));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const cache = options.cache;
  const key = cache ? null : rasterKey(options);
  const cached = key ? options.retained?.cache.get(key) : cache?.rasters.get(cache.face);
  if (cached) {
    ctx.putImageData(cached, 0, 0);
    return { canvas, rect: { x: left, y: top } };
  }
  const levels = getSourceLevels(source, frame);
  if (!levels) return null;
  const target = cache?.rasters.acquire(ctx, width, height);
  const output = target ?? (scratch = getBuffer(ctx, scratch, width, height));
  const pixels = new Uint32Array(output.data.buffer);
  pixels.fill(0);

  const { a, b, c, d, e, f, g, h } = homography;
  const partial = perspectiveAmount !== 1 && (g !== 0 || h !== 0);
  const [p0, p1, p2, p3] = points;
  const uTop = 1 + g;
  const vLeft = 1 + h;
  const uBottom = (1 + g + h) / vLeft;
  const vRight = (1 + g + h) / uTop;
  // An edge whose parameter runs backwards folds the grid and has no unique inverse.
  const minEdgeRate = Math.min(
    uTop,
    1 / uTop,
    uBottom,
    1 / uBottom,
    vLeft,
    1 / vLeft,
    vRight,
    1 / vRight
  );
  const amount = Math.max(0, Math.min(perspectiveAmount, 1 / (1 - minEdgeRate)));
  const sampleU = partial ? invertGridAxis(p0, p1, p3, p2, uTop, uBottom, amount) : null;
  const sampleV = partial ? invertGridAxis(p0, p3, p1, p2, vLeft, vRight, amount) : null;
  const ux = e - f * h;
  const uy = c * h - b;
  const uConstant = b * f - c * e;
  const vx = f * g - d;
  const vy = a - c * g;
  const vConstant = c * d - a * f;
  const wx = d * h - e * g;
  const wy = b * g - a * h;
  const wConstant = a * e - b * d;
  const edges = coverageVerts.map((point, index) => {
    const next = coverageVerts[(index + 1) % coverageVerts.length];
    const start = point.y < next.y ? point : next;
    const end = start === point ? next : point;
    return { start, end, slope: (end.x - start.x) / (end.y - start.y) };
  });

  const getRowSpan = (py: number) => {
    let minX = Infinity;
    let maxX = -Infinity;
    for (const { start, end, slope } of edges) {
      if (py < start.y || py >= end.y) continue;
      const x = start.x + (py - start.y) * slope;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    }
    return [Math.max(left, Math.ceil(minX - 0.5)), Math.min(right, Math.ceil(maxX - 0.5))];
  };
  const getFootprint = (x: number, y: number) => {
    const w = wx * x + wy * y + wConstant;
    const u = (ux * x + uy * y + uConstant) / w;
    const v = (vx * x + vy * y + vConstant) / w;
    const footprint = (sample: NonNullable<typeof sampleU>) =>
      Math.hypot(sample(x + 0.5, y) - sample(x - 0.5, y), sample(x, y + 0.5) - sample(x, y - 0.5));
    const footprintU = sampleU
      ? footprint(sampleU)
      : Math.hypot(ux - wx * u, uy - wy * u) / Math.abs(w);
    const footprintV = sampleV
      ? footprint(sampleV)
      : Math.hypot(vx - wx * v, vy - wy * v) / Math.abs(w);
    return [
      (textureRotation === 90 ? footprintV * repeatsY : footprintU * repeatsX) * frame.w,
      (textureRotation === 90 ? footprintU * repeatsX : footprintV * repeatsY) * frame.h,
    ];
  };
  let mipReference = 2;
  if (!separateFiltering && points.some((point) => point.y > options.height) && (g || h)) {
    const [start, end] = getRowSpan(bottom - 0.5);
    if (start < end) {
      const footprint = Math.max(...getFootprint((start + end) / 2, bottom - 0.5));
      if (Number.isFinite(footprint)) mipReference = Math.max(mipReference, footprint);
    }
  }
  const blurStart = Number.isFinite(farBlurStart) ? Math.max(1, farBlurStart) : 8;
  const blurStrength = Number.isFinite(farBlur) ? Math.min(4, Math.max(0, farBlur)) : 0;

  // One common inverse map across the whole Quad removes triangle diagonal discontinuities.
  const rowAffine = Math.abs(wx) <= 1e-10 * Math.abs(wy);
  for (let y = top; y < bottom; y++) {
    const py = y + 0.5;
    const [startX, endX] = getRowSpan(py);
    if (startX >= endX) continue;
    const px = startX + 0.5;
    let uNumerator = ux * px + uy * py + uConstant;
    let vNumerator = vx * px + vy * py + vConstant;
    let denominator = wx * px + wy * py + wConstant;
    const rowInverse = 1 / denominator;
    const [spanU, spanV] = getFootprint((startX + endX) / 2, py);
    const span = Math.max(spanU, spanV);
    const blur =
      blurStrength && span >= blurStart ? blurStrength * Math.min(1, span / blurStart - 1) : 0;
    const sharedSpan = span / mipReference;
    // shortcut: estimate one footprint per row until skewed surfaces need finer sampling.
    const mipU = Math.floor(Math.log2(Math.max(1, separateFiltering ? spanU : sharedSpan)) + blur);
    const mipV = Math.floor(Math.log2(Math.max(1, separateFiltering ? spanV : sharedSpan)) + blur);
    const level = levels.getLevel(mipU, mipV);
    if (!level) return null;
    let index = (y - top) * width + startX - left;
    for (let x = startX; x < endX; x++, index++) {
      const inverse = rowAffine ? rowInverse : 1 / denominator;
      let u =
        (sampleU ? sampleU(x + 0.5, py) : Math.max(0, Math.min(1, uNumerator * inverse))) *
        repeatsX;
      let v =
        (sampleV ? sampleV(x + 0.5, py) : Math.max(0, Math.min(1, vNumerator * inverse))) *
        repeatsY;
      if (u > 1 || repeatsX > 1) u -= Math.floor(u);
      if (v > 1 || repeatsY > 1) v -= Math.floor(v);
      if (flipX) u = 1 - u;
      if (flipY) v = 1 - v;
      if (textureRotation === 90) {
        const previousU = u;
        u = v;
        v = 1 - previousU;
      } else if (textureRotation === 180) {
        u = 1 - u;
        v = 1 - v;
      }
      const sx = Math.min(level.width - 1, Math.floor(u * level.width));
      const sy = Math.min(level.height - 1, Math.floor(v * level.height));
      const color = level.pixels[sy * level.width + sx];
      if (!opaqueOnly || color >>> 24 === 255) pixels[index] = color;
      uNumerator += ux;
      vNumerator += vx;
      denominator += wx;
    }
  }
  ctx.putImageData(output, 0, 0);
  if (target && cache) cache.rasters.set(cache.face, target);
  // Transfer ownership: later rasterizations must never overwrite retained pixels.
  if (key && options.retained?.cache.store(key, output)) scratch = undefined;
  return { canvas, rect: { x: left, y: top } };
}
