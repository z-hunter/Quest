/** Map refs use 'builtin' and 'none' sentinels, or a project resource path. */
export type MirrorWetSurfaceMapRef = string;

export interface MirrorWetSurface {
  enabled: boolean;
  reflectionOpacity: number;
  blurX: number;
  blurY: number;
  distortionX: number;
  distortionY: number;
  distortionScaleU: number;
  distortionScaleV: number;
  wetnessScaleU: number;
  wetnessScaleV: number;
  distortionMap: MirrorWetSurfaceMapRef;
  wetnessMap: MirrorWetSurfaceMapRef;
  distortionRotation: 0 | 90;
  wetnessRotation: 0 | 90;
}

export const DEFAULT_MIRROR_WET_SURFACE: MirrorWetSurface = {
  enabled: false,
  reflectionOpacity: 0.45,
  blurX: 0,
  blurY: 6,
  distortionX: 3,
  distortionY: 1,
  distortionScaleU: 1,
  distortionScaleV: 1,
  wetnessScaleU: 1,
  wetnessScaleV: 1,
  distortionMap: 'builtin',
  wetnessMap: 'builtin',
  distortionRotation: 0,
  wetnessRotation: 0,
};

export function normalizeMirrorWetSurface(value: unknown): MirrorWetSurface {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const number = (key: keyof MirrorWetSurface, fallback: number, min: number, max: number) => {
    const candidate = source[key];
    return typeof candidate === 'number' && Number.isFinite(candidate)
      ? Math.min(max, Math.max(min, candidate))
      : fallback;
  };
  const mapRef = (candidate: unknown): MirrorWetSurfaceMapRef =>
    typeof candidate === 'string' && candidate.trim() ? candidate.trim() : 'builtin';
  return {
    enabled: source.enabled === true,
    reflectionOpacity: number(
      'reflectionOpacity',
      DEFAULT_MIRROR_WET_SURFACE.reflectionOpacity,
      0,
      1
    ),
    blurX: number('blurX', DEFAULT_MIRROR_WET_SURFACE.blurX, 0, 64),
    blurY: number('blurY', DEFAULT_MIRROR_WET_SURFACE.blurY, 0, 64),
    distortionX: number('distortionX', DEFAULT_MIRROR_WET_SURFACE.distortionX, 0, 64),
    distortionY: number('distortionY', DEFAULT_MIRROR_WET_SURFACE.distortionY, 0, 64),
    distortionScaleU: number(
      'distortionScaleU',
      DEFAULT_MIRROR_WET_SURFACE.distortionScaleU,
      0.01,
      64
    ),
    distortionScaleV: number(
      'distortionScaleV',
      DEFAULT_MIRROR_WET_SURFACE.distortionScaleV,
      0.01,
      64
    ),
    wetnessScaleU: number('wetnessScaleU', DEFAULT_MIRROR_WET_SURFACE.wetnessScaleU, 0.01, 64),
    wetnessScaleV: number('wetnessScaleV', DEFAULT_MIRROR_WET_SURFACE.wetnessScaleV, 0.01, 64),
    distortionMap: mapRef(source.distortionMap),
    wetnessMap: mapRef(source.wetnessMap),
    distortionRotation: source.distortionRotation === 90 ? 90 : 0,
    wetnessRotation: source.wetnessRotation === 90 ? 90 : 0,
  };
}
