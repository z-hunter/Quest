import type { Point2D } from '../utils/Parallax';
import { doPolygonsIntersect2D } from '../utils/MirrorMath';

export const DEFAULT_MIRROR_CROP_PIXEL_BUDGET = 4_194_304;
export const MIN_MIRROR_RENDER_SCALE = 0.25;
export const MAX_MIRROR_RENDER_SCALE = 2;
export const MAX_MIRROR_CROP_DIMENSION = 8192;

export interface MirrorCrop {
  /** Crop origin in logical canvas coordinates. */
  x: number;
  y: number;
  /** Clipped crop size in logical canvas coordinates. */
  width: number;
  height: number;
  /** Actual integer backing-target dimensions. A fractional pixel of padding may remain. */
  targetWidth: number;
  targetHeight: number;
  /**
   * Uniform logical-to-target scale. Composite only the content rectangle
   * (0, 0, width * renderScale, height * renderScale); do not stretch the full
   * backing target when ceil rounding leaves padding.
   */
  renderScale: number;
}

/**
 * Computes a bounded screen-space crop for a projected four-corner aperture.
 * Returns null for invalid, offscreen, or subpixel apertures; it allocates no canvas.
 */
export function computeMirrorCrop(
  aperture: readonly Point2D[],
  canvasWidth: number,
  canvasHeight: number,
  renderScale = 1,
  maxTargetPixels = DEFAULT_MIRROR_CROP_PIXEL_BUDGET
): MirrorCrop | null {
  if (
    !Array.isArray(aperture) ||
    aperture.length !== 4 ||
    !aperture.every((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y)) ||
    !Number.isFinite(canvasWidth) ||
    canvasWidth <= 0 ||
    !Number.isFinite(canvasHeight) ||
    canvasHeight <= 0 ||
    !Number.isFinite(renderScale) ||
    renderScale <= 0 ||
    !Number.isFinite(maxTargetPixels) ||
    maxTargetPixels < 1
  )
    return null;

  const left = Math.max(0, Math.min(...aperture.map(({ x }) => x)));
  const top = Math.max(0, Math.min(...aperture.map(({ y }) => y)));
  const right = Math.min(canvasWidth, Math.max(...aperture.map(({ x }) => x)));
  const bottom = Math.min(canvasHeight, Math.max(...aperture.map(({ y }) => y)));
  const width = right - left;
  const height = bottom - top;
  // Subpixel slivers are not useful render targets and often indicate a collapsed host.
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return null;
  if (
    !doPolygonsIntersect2D(aperture, [
      { x: 0, y: 0 },
      { x: canvasWidth, y: 0 },
      { x: canvasWidth, y: canvasHeight },
      { x: 0, y: canvasHeight },
    ])
  )
    return null;
  const origin = aperture[0];
  const doubleArea = aperture.reduce((sum, point, index) => {
    const next = aperture[(index + 1) % aperture.length];
    return (
      sum + (point.x - origin.x) * (next.y - origin.y) - (point.y - origin.y) * (next.x - origin.x)
    );
  }, 0);
  if (!Number.isFinite(doubleArea) || Math.abs(doubleArea) < 2) return null;

  const pixelBudget = Math.min(Math.floor(maxTargetPixels), DEFAULT_MIRROR_CROP_PIXEL_BUDGET);
  if (pixelBudget < 1) return null;
  const requestedScale = Math.min(
    MAX_MIRROR_RENDER_SCALE,
    Math.max(MIN_MIRROR_RENDER_SCALE, renderScale)
  );

  const requestedWidth = Math.max(
    1,
    Math.min(MAX_MIRROR_CROP_DIMENSION, Math.ceil(width * requestedScale))
  );
  const requestedHeight = Math.max(
    1,
    Math.min(MAX_MIRROR_CROP_DIMENSION, Math.ceil(height * requestedScale))
  );
  let targetWidth = requestedWidth;
  let targetHeight = requestedHeight;

  // Fit integer backing dimensions while preserving a single uniform scale.
  // Handle extreme aspect ratios without loops proportional to their dimensions.
  if (targetWidth > pixelBudget / targetHeight) {
    if (width >= height) {
      targetHeight = Math.min(
        targetHeight,
        Math.max(1, Math.floor(Math.sqrt(pixelBudget * (height / width))))
      );
      targetWidth = Math.min(targetWidth, Math.max(1, Math.floor(pixelBudget / targetHeight)));
    } else {
      targetWidth = Math.min(
        targetWidth,
        Math.max(1, Math.floor(Math.sqrt(pixelBudget * (width / height))))
      );
      targetHeight = Math.min(targetHeight, Math.max(1, Math.floor(pixelBudget / targetWidth)));
    }
  }
  const actualScale = Math.min(requestedScale, targetWidth / width, targetHeight / height);
  // Ceil dimensions cover the uniformly scaled crop; at most fractional pixel
  // padding remains in the backing canvas and must not be stretched on composite.
  targetWidth = Math.max(1, Math.ceil(width * actualScale));
  targetHeight = Math.max(1, Math.ceil(height * actualScale));
  if (
    targetWidth > MAX_MIRROR_CROP_DIMENSION ||
    targetHeight > MAX_MIRROR_CROP_DIMENSION ||
    targetWidth > pixelBudget / targetHeight
  )
    return null;
  if (![left, top, width, height, targetWidth, targetHeight, actualScale].every(Number.isFinite))
    return null;
  return { x: left, y: top, width, height, targetWidth, targetHeight, renderScale: actualScale };
}
