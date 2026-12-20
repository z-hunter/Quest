import {
  buildQuadTextureMesh,
  createQuadHomography,
  drawTexturedTriangle,
  type QuadPoint,
} from '../entities/QuadObject';

export interface ProjectedSpriteFrame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface ProjectedSpriteOptions {
  readonly image: CanvasImageSource;
  readonly frame: ProjectedSpriteFrame;
  readonly corners: readonly [QuadPoint, QuadPoint, QuadPoint, QuadPoint];
  readonly ctx: CanvasRenderingContext2D;
  /** Mirrors an asset's UVs when the source has no directional frame. */
  readonly flipX?: boolean;
  readonly flipY?: boolean;
}

/** Draws an immutable sprite frame into a projected quad using the shared Quad mesh rasterizer. */
export function drawProjectedSprite({
  image,
  frame,
  corners,
  ctx,
  flipX = false,
  flipY = false,
}: ProjectedSpriteOptions): boolean {
  if (
    !image ||
    !ctx ||
    !frame ||
    !corners ||
    corners.length !== 4 ||
    ![frame.x, frame.y, frame.w, frame.h].every(Number.isFinite) ||
    frame.w <= 0 ||
    frame.h <= 0 ||
    corners.some((point) => !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) ||
    !createQuadHomography(corners[0], corners[1], corners[2], corners[3])
  ) {
    return false;
  }

  const mesh = buildQuadTextureMesh(
    corners[0],
    corners[1],
    corners[2],
    corners[3],
    'stretch',
    1,
    1,
    1,
    0.75
  );
  if (mesh.length === 0) return false;

  ctx.save();
  ctx.beginPath();
  corners.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.clip();

  const uv = (u: number, v: number): QuadPoint => ({
    x: flipX ? 1 - u : u,
    y: flipY ? 1 - v : v,
  });
  for (const cell of mesh) {
    const [p00, p10, p11, p01] = cell.points;
    const uv00 = uv(cell.u0, cell.v0);
    const uv10 = uv(cell.u1, cell.v0);
    const uv11 = uv(cell.u1, cell.v1);
    const uv01 = uv(cell.u0, cell.v1);
    if (cell.diagonal === 'forward') {
      drawTexturedTriangle(ctx, image, frame, p00, p10, p11, uv00, uv10, uv11, 0.75);
      drawTexturedTriangle(ctx, image, frame, p00, p11, p01, uv00, uv11, uv01, 0.75);
    } else {
      drawTexturedTriangle(ctx, image, frame, p00, p10, p01, uv00, uv10, uv01, 0.75);
      drawTexturedTriangle(ctx, image, frame, p10, p11, p01, uv10, uv11, uv01, 0.75);
    }
  }
  ctx.restore();
  return true;
}
