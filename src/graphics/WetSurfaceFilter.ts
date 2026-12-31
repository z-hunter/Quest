import type { MirrorWetSurface } from '../systems/ComponentSystem';

export interface WetSurfaceMap {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface WetSurfaceUv {
  /** Row-major normalized material UV pairs, two values per output pixel. */
  values: Float32Array;
  renderScale: number;
}

const MAP_SIZE = 256;
let distortionMap: WetSurfaceMap | undefined;
let wetnessMap: WetSurfaceMap | undefined;
let scratchA: Float32Array<ArrayBufferLike> = new Float32Array(0);
let scratchB: Float32Array<ArrayBufferLike> = new Float32Array(0);
const sampledChannels = new Float64Array(2);
const sampledPixel = new Float64Array(4);

function scratch(buffer: Float32Array, length: number): Float32Array {
  return buffer.length >= length ? buffer : new Float32Array(length);
}

function hash(x: number, y: number, seed: number): number {
  let value = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ seed;
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
  value = Math.imul(value ^ (value >>> 12), 0x297a2d39);
  return ((value ^ (value >>> 15)) >>> 0) / 0xffffffff;
}

function periodicNoise(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number
): number {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  const fx = x - ix,
    fy = y - iy;
  const smoothX = fx * fx * (3 - 2 * fx),
    smoothY = fy * fy * (3 - 2 * fy);
  const at = (px: number, py: number) =>
    hash(((px % periodX) + periodX) % periodX, ((py % periodY) + periodY) % periodY, seed);
  const top = at(ix, iy) * (1 - smoothX) + at(ix + 1, iy) * smoothX;
  const bottom = at(ix, iy + 1) * (1 - smoothX) + at(ix + 1, iy + 1) * smoothX;
  return top * (1 - smoothY) + bottom * smoothY;
}

function makeBuiltInMap(kind: 'distortion' | 'wetness'): WetSurfaceMap {
  const data = new Uint8ClampedArray(MAP_SIZE * MAP_SIZE * 4);
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const index = (y * MAP_SIZE + x) * 4;
      const broad = periodicNoise((x * 5) / MAP_SIZE, (y * 13) / MAP_SIZE, 5, 13, 0x51f15e);
      const mid = periodicNoise((x * 13) / MAP_SIZE, (y * 61) / MAP_SIZE, 13, 61, 0x2e91ac);
      const fine = periodicNoise((x * 33) / MAP_SIZE, (y * 121) / MAP_SIZE, 33, 121, 0x74d3b1);
      if (kind === 'distortion') {
        const signal = broad * 0.25 + mid * 0.5 + fine * 0.25;
        data[index] = Math.round(128 + (signal - 0.5) * 255 * 2.5);
        data[index + 1] = Math.round(
          255 *
            (periodicNoise((x * 7) / MAP_SIZE, (y * 19) / MAP_SIZE, 7, 19, 0x19a77d) * 0.25 +
              periodicNoise((x * 17) / MAP_SIZE, (y * 73) / MAP_SIZE, 17, 73, 0x9d138f) * 0.5 +
              periodicNoise((x * 41) / MAP_SIZE, (y * 139) / MAP_SIZE, 41, 139, 0x6a2c71) * 0.25)
        );
        data[index + 2] = 128;
      } else {
        const wetBroad = periodicNoise((x * 4) / MAP_SIZE, (y * 11) / MAP_SIZE, 4, 11, 0x43f20b);
        const wetMid = periodicNoise((x * 11) / MAP_SIZE, (y * 53) / MAP_SIZE, 11, 53, 0x8b1d6f);
        const wetFine = periodicNoise((x * 29) / MAP_SIZE, (y * 109) / MAP_SIZE, 29, 109, 0xc13e91);
        const value = Math.max(
          0,
          Math.min(1, (wetBroad * 0.25 + wetMid * 0.5 + wetFine * 0.25 - 0.38) / 0.32)
        );
        data[index] = Math.round(255 * value);
        data[index + 1] = data[index];
        data[index + 2] = data[index];
      }
      data[index + 3] = 255;
    }
  }
  return { width: MAP_SIZE, height: MAP_SIZE, data };
}

export function getBuiltInWetSurfaceMap(kind: 'distortion' | 'wetness'): WetSurfaceMap {
  if (kind === 'distortion') return (distortionMap ??= makeBuiltInMap(kind));
  return (wetnessMap ??= makeBuiltInMap(kind));
}

function validMap(map: WetSurfaceMap | null): map is WetSurfaceMap {
  return (
    !!map &&
    Number.isInteger(map.width) &&
    map.width > 0 &&
    Number.isInteger(map.height) &&
    map.height > 0 &&
    map.data.length >= map.width * map.height * 4
  );
}

function sampleChannels(map: WetSurfaceMap, u: number, v: number, output: Float64Array): void {
  const data = map.data;
  const wrappedU = u - Math.floor(u),
    wrappedV = v - Math.floor(v);
  const x = wrappedU * map.width - 0.5,
    y = wrappedV * map.height - 0.5;
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    fx = x - x0,
    fy = y - y0;
  const left = x0 < 0 ? map.width - 1 : x0;
  const right = x0 + 1 === map.width ? 0 : x0 + 1;
  const top = y0 < 0 ? map.height - 1 : y0;
  const bottom = y0 + 1 === map.height ? 0 : y0 + 1;
  const i00 = (top * map.width + left) * 4,
    i10 = (top * map.width + right) * 4;
  const i01 = (bottom * map.width + left) * 4,
    i11 = (bottom * map.width + right) * 4;
  for (let channel = 0; channel < 2; channel++) {
    const upper = (data[i00 + channel] * (1 - fx) + data[i10 + channel] * fx) / 255;
    const lower = (data[i01 + channel] * (1 - fx) + data[i11 + channel] * fx) / 255;
    output[channel] = upper * (1 - fy) + lower * fy;
  }
}

function sampleRed(map: WetSurfaceMap, u: number, v: number): number {
  const data = map.data;
  const wrappedU = u - Math.floor(u),
    wrappedV = v - Math.floor(v);
  const x = wrappedU * map.width - 0.5,
    y = wrappedV * map.height - 0.5;
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    fx = x - x0,
    fy = y - y0;
  const left = x0 < 0 ? map.width - 1 : x0;
  const right = x0 + 1 === map.width ? 0 : x0 + 1;
  const top = y0 < 0 ? map.height - 1 : y0;
  const bottom = y0 + 1 === map.height ? 0 : y0 + 1;
  const i00 = (top * map.width + left) * 4,
    i10 = (top * map.width + right) * 4;
  const i01 = (bottom * map.width + left) * 4,
    i11 = (bottom * map.width + right) * 4;
  const upper = (data[i00] * (1 - fx) + data[i10] * fx) / 255;
  const lower = (data[i01] * (1 - fx) + data[i11] * fx) / 255;
  return upper * (1 - fy) + lower * fy;
}

function blurAxis(
  source: Float32Array,
  target: Float32Array,
  width: number,
  height: number,
  radius: number,
  horizontal: boolean
): void {
  const span = radius * 2 + 1;
  const lines = horizontal ? height : width,
    length = horizontal ? width : height;
  for (let line = 0; line < lines; line++) {
    let r = 0,
      g = 0,
      b = 0,
      a = 0;
    for (let offset = 0; offset <= radius; offset++) {
      if (offset >= length) continue;
      const index = horizontal ? (line * width + offset) * 4 : (offset * width + line) * 4;
      r += source[index];
      g += source[index + 1];
      b += source[index + 2];
      a += source[index + 3];
    }
    for (let position = 0; position < length; position++) {
      const index = horizontal ? (line * width + position) * 4 : (position * width + line) * 4;
      target[index] = r / span;
      target[index + 1] = g / span;
      target[index + 2] = b / span;
      target[index + 3] = a / span;
      const remove = position - radius;
      const add = position + radius + 1;
      if (remove >= 0) {
        const sourceIndex = horizontal ? (line * width + remove) * 4 : (remove * width + line) * 4;
        r -= source[sourceIndex];
        g -= source[sourceIndex + 1];
        b -= source[sourceIndex + 2];
        a -= source[sourceIndex + 3];
      }
      if (add < length) {
        const sourceIndex = horizontal ? (line * width + add) * 4 : (add * width + line) * 4;
        r += source[sourceIndex];
        g += source[sourceIndex + 1];
        b += source[sourceIndex + 2];
        a += source[sourceIndex + 3];
      }
    }
  }
}

function samplePremultipliedPixel(
  data: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  output: Float64Array
): void {
  if (x < 0 || y < 0 || x > width - 1 || y > height - 1) {
    output.fill(0);
    return;
  }
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    x1 = Math.min(width - 1, x0 + 1),
    y1 = Math.min(height - 1, y0 + 1);
  const fx = x - x0,
    fy = y - y0;
  const i00 = (y0 * width + x0) * 4,
    i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4,
    i11 = (y1 * width + x1) * 4;
  for (let channel = 0; channel < 4; channel++) {
    const top = data[i00 + channel] * (1 - fx) + data[i10 + channel] * fx;
    const bottom = data[i01 + channel] * (1 - fx) + data[i11 + channel] * fx;
    output[channel] = top * (1 - fy) + bottom * fy;
  }
}

export function applyWetSurface(
  source: ImageData,
  target: ImageData,
  config: MirrorWetSurface,
  uv: WetSurfaceUv,
  distortion: WetSurfaceMap | null,
  wetness: WetSurfaceMap | null
): void {
  const { width, height } = source;
  if (target.width !== width || target.height !== height || uv.values.length < width * height * 2)
    throw new RangeError('Wet surface buffers must have matching dimensions and UVs');
  const count = width * height;
  const length = count * 4;
  const sourceData = source.data;
  const targetData = target.data;
  const uvValues = uv.values;
  const scale = Number.isFinite(uv.renderScale) && uv.renderScale > 0 ? uv.renderScale : 1;
  const radiusX = Math.min(
    width,
    Math.max(0, Math.round((Number.isFinite(config.blurX) ? config.blurX : 0) * scale))
  );
  const radiusY = Math.min(
    height,
    Math.max(0, Math.round((Number.isFinite(config.blurY) ? config.blurY : 0) * scale))
  );
  const hasDistortion = validMap(distortion),
    hasWetness = validMap(wetness);
  const opacity = Number.isFinite(config.reflectionOpacity)
    ? Math.max(0, Math.min(1, config.reflectionOpacity))
    : 0;
  const ampX = Number.isFinite(config.distortionX) ? Math.max(0, config.distortionX) * scale : 0;
  const ampY = Number.isFinite(config.distortionY) ? Math.max(0, config.distortionY) * scale : 0;
  const useDistortion = hasDistortion && (ampX !== 0 || ampY !== 0);
  const distortionScaleU =
    Number.isFinite(config.distortionScaleU) && config.distortionScaleU > 0
      ? config.distortionScaleU
      : 1;
  const distortionScaleV =
    Number.isFinite(config.distortionScaleV) && config.distortionScaleV > 0
      ? config.distortionScaleV
      : 1;
  const wetnessScaleU =
    Number.isFinite(config.wetnessScaleU) && config.wetnessScaleU > 0 ? config.wetnessScaleU : 1;
  const wetnessScaleV =
    Number.isFinite(config.wetnessScaleV) && config.wetnessScaleV > 0 ? config.wetnessScaleV : 1;

  const rotateWetness = config.wetnessRotation === 90;
  const rotateDistortion = config.distortionRotation === 90;
  if (radiusX === 0 && radiusY === 0 && !useDistortion) {
    let pixel = 0;
    let uvIndex = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++, pixel += 4, uvIndex += 2) {
        const wet = hasWetness
          ? sampleRed(
              wetness,
              (rotateWetness ? uvValues[uvIndex + 1] : uvValues[uvIndex]) * wetnessScaleU,
              (rotateWetness ? 1 - uvValues[uvIndex] : uvValues[uvIndex + 1]) * wetnessScaleV
            )
          : 1;
        const alpha = sourceData[pixel + 3] * opacity * wet;
        targetData[pixel + 3] = alpha;
        if (alpha > 0) {
          targetData[pixel] = sourceData[pixel];
          targetData[pixel + 1] = sourceData[pixel + 1];
          targetData[pixel + 2] = sourceData[pixel + 2];
        } else targetData[pixel] = targetData[pixel + 1] = targetData[pixel + 2] = 0;
      }
    }
    return;
  }

  scratchA = scratch(scratchA, length);
  scratchB = scratch(scratchB, length);
  const premultiplied = scratchA;
  for (let index = 0; index < count; index++) {
    const pixel = index * 4,
      alpha = sourceData[pixel + 3] / 255;
    premultiplied[pixel] = sourceData[pixel] * alpha;
    premultiplied[pixel + 1] = sourceData[pixel + 1] * alpha;
    premultiplied[pixel + 2] = sourceData[pixel + 2] * alpha;
    premultiplied[pixel + 3] = sourceData[pixel + 3];
  }
  let blurred = premultiplied;
  if (radiusX) {
    blurred = scratchB;
    blurAxis(premultiplied, blurred, width, height, radiusX, true);
  }
  if (radiusY) {
    const next = blurred === scratchA ? scratchB : scratchA;
    blurAxis(blurred, next, width, height, radiusY, false);
    blurred = next;
  }
  let pixel = 0;
  let uvIndex = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++, pixel += 4, uvIndex += 2) {
      const u = uvValues[uvIndex],
        v = uvValues[uvIndex + 1];
      if (useDistortion)
        sampleChannels(
          distortion,
          (rotateDistortion ? v : u) * distortionScaleU,
          (rotateDistortion ? 1 - u : v) * distortionScaleV,
          sampledChannels
        );
      const du = useDistortion ? (sampledChannels[0] * 2 - 1) * ampX : 0;
      const dv = useDistortion ? (sampledChannels[1] * 2 - 1) * ampY : 0;
      const wet = hasWetness
        ? sampleRed(
            wetness,
            (rotateWetness ? v : u) * wetnessScaleU,
            (rotateWetness ? 1 - u : v) * wetnessScaleV
          )
        : 1;
      const factor = opacity * wet;
      samplePremultipliedPixel(blurred, width, height, x + du, y + dv, sampledPixel);
      const alpha = sampledPixel[3] * factor;
      targetData[pixel + 3] = alpha;
      if (alpha > 0) {
        targetData[pixel] = Math.min(255, (sampledPixel[0] * factor * 255) / alpha);
        targetData[pixel + 1] = Math.min(255, (sampledPixel[1] * factor * 255) / alpha);
        targetData[pixel + 2] = Math.min(255, (sampledPixel[2] * factor * 255) / alpha);
      } else targetData[pixel] = targetData[pixel + 1] = targetData[pixel + 2] = 0;
    }
  }
}
