import type { QuadHomography, QuadPoint } from '../entities/QuadObject';

interface RasterOptions {
  source: HTMLImageElement;
  frame: { x: number; y: number; w: number; h: number };
  homography: QuadHomography;
  screenVerts: readonly QuadPoint[];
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
}

let outputCanvas: HTMLCanvasElement | undefined;
let output: ImageData | undefined;
let sourceCanvas: HTMLCanvasElement | undefined;
type TextureLevel = { width: number; height: number; pixels: Uint32Array };
const sourceCache = new WeakMap<
  HTMLImageElement,
  { key: string; levels: Map<string, TextureLevel> }
>();

function getSourceLevels(source: HTMLImageElement, frame: RasterOptions['frame']) {
  const key = [source.currentSrc, frame.x, frame.y, frame.w, frame.h].join('|');
  const cached = sourceCache.get(source);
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
    screenVerts: points,
    repeatsX,
    repeatsY,
    flipX,
    flipY,
    textureRotation = 0,
    separateFiltering = true,
    farBlurStart = 8,
    farBlur = 0,
  } = options;
  if (typeof document === 'undefined' || !source.naturalWidth) return null;
  const left = Math.max(0, Math.floor(Math.min(...points.map((p) => p.x))));
  const top = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y))));
  const right = Math.min(options.width, Math.ceil(Math.max(...points.map((p) => p.x))));
  const bottom = Math.min(options.height, Math.ceil(Math.max(...points.map((p) => p.y))));
  const width = right - left;
  const height = bottom - top;
  if (width <= 0 || height <= 0) return null;

  const levels = getSourceLevels(source, frame);
  const canvas = (outputCanvas ??= document.createElement('canvas'));
  const ctx = canvas.getContext('2d');
  if (!levels || !ctx) return null;
  if (!output || output.width !== width || output.height !== height) {
    canvas.width = width;
    canvas.height = height;
    output = ctx.createImageData(width, height);
  }
  const pixels = new Uint32Array(output.data.buffer);
  pixels.fill(0);

  const { a, b, c, d, e, f, g, h } = homography;
  const ux = e - f * h;
  const uy = c * h - b;
  const uConstant = b * f - c * e;
  const vx = f * g - d;
  const vy = a - c * g;
  const vConstant = c * d - a * f;
  const wx = d * h - e * g;
  const wy = b * g - a * h;
  const wConstant = a * e - b * d;
  const edges = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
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
    const footprintU = Math.hypot(ux - wx * u, uy - wy * u);
    const footprintV = Math.hypot(vx - wx * v, vy - wy * v);
    return [
      ((textureRotation === 90 ? footprintV * repeatsY : footprintU * repeatsX) * frame.w) /
        Math.abs(w),
      ((textureRotation === 90 ? footprintU * repeatsX : footprintV * repeatsY) * frame.h) /
        Math.abs(w),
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
      let u = Math.max(0, Math.min(1, uNumerator * inverse)) * repeatsX;
      let v = Math.max(0, Math.min(1, vNumerator * inverse)) * repeatsY;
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
      pixels[index] = level.pixels[sy * level.width + sx];
      uNumerator += ux;
      vNumerator += vx;
      denominator += wx;
    }
  }
  ctx.putImageData(output, 0, 0);
  return { canvas, rect: { x: left, y: top } };
}
