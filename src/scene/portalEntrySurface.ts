import type { QuadObject } from '../entities/QuadObject';

export function getPortalEntrySurfaceCandidates(
  surface: QuadObject,
  visual: { x: number; y: number },
  desiredP: number
): Array<{ u: number; v: number }> {
  const metrics = surface.getSurfaceMetricsAt(visual.x, visual.y, true);
  if (!metrics) return [];

  const candidates = [{ u: metrics.u, v: metrics.v }];
  for (const axis of ['u', 'v'] as const) {
    const pAt = (value: number) =>
      surface.getParallaxAtGrid(axis === 'u' ? value : metrics.u, axis === 'v' ? value : metrics.v);
    let low = 0;
    let high = 1;
    const first = pAt(low);
    const last = pAt(high);
    if (desiredP < Math.min(first, last) || desiredP > Math.max(first, last) || first === last)
      continue;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (pAt(mid) < desiredP === first < last) low = mid;
      else high = mid;
    }
    candidates.push({
      u: axis === 'u' ? (low + high) / 2 : metrics.u,
      v: axis === 'v' ? (low + high) / 2 : metrics.v,
    });
  }
  candidates.sort((a, b) => {
    const errorA = Math.abs(surface.getParallaxAtGrid(a.u, a.v) - desiredP);
    const errorB = Math.abs(surface.getParallaxAtGrid(b.u, b.v) - desiredP);
    if (Math.abs(errorA - errorB) > 0.00001) return errorA - errorB;
    const pa = surface.getGridPointAt(a.u, a.v, true);
    const pb = surface.getGridPointAt(b.u, b.v, true);
    return (
      Math.hypot(pa.x - visual.x, pa.y - visual.y) - Math.hypot(pb.x - visual.x, pb.y - visual.y)
    );
  });
  return candidates;
}
