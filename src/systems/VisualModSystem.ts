import { Entity } from '../entities/Entity';
import { QuadObject } from '../entities/QuadObject';
import { Triggerbox } from '../entities/Triggerbox';
import { Walkbox } from '../entities/Walkbox';
import type { Scene } from '../scene/Scene';
import { VISUAL_VALUE_KEYS, type VisualModComponent, type VisualValues } from './VisualModTypes';

type Point = { x: number; y: number };
type Shape = {
  points: Point[];
  triangles: Point[][];
  bounds: { left: number; top: number; right: number; bottom: number };
};

function makeShape(points: Point[]): Shape | null {
  points = points.filter(
    (point, index) =>
      index === 0 || point.x !== points[index - 1].x || point.y !== points[index - 1].y
  );
  if (
    points.length > 3 &&
    points[0].x === points[points.length - 1].x &&
    points[0].y === points[points.length - 1].y
  )
    points.pop();
  if (points.length < 3 || points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y)))
    return null;
  const xs = points.map(({ x }) => x),
    ys = points.map(({ y }) => y);
  const area = points.reduce(
    (sum, point, index) =>
      sum +
      point.x * points[(index + 1) % points.length].y -
      points[(index + 1) % points.length].x * point.y,
    0
  );
  if (area === 0) return null;
  const winding = Math.sign(area),
    indices = points.map((_, index) => index),
    triangles: Point[][] = [];
  const cross = (a: Point, b: Point, c: Point) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  while (indices.length > 3) {
    let clipped = false;
    for (let i = 0; i < indices.length; i++) {
      const a = points[indices[(i + indices.length - 1) % indices.length]],
        b = points[indices[i]],
        c = points[indices[(i + 1) % indices.length]];
      if (cross(a, b, c) * winding <= 0) continue;
      if (
        indices.some((index) => {
          const p = points[index];
          if (p === a || p === b || p === c) return false;
          const x = cross(a, b, p) * winding,
            y = cross(b, c, p) * winding,
            z = cross(c, a, p) * winding;
          return x >= 0 && y >= 0 && z >= 0;
        })
      )
        continue;
      triangles.push([a, b, c]);
      indices.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) return null;
  }
  const last = indices.map((index) => points[index]);
  if (cross(last[0], last[1], last[2]) === 0) return null;
  triangles.push(last);
  return {
    points,
    triangles,
    bounds: {
      left: Math.min(...xs),
      top: Math.min(...ys),
      right: Math.max(...xs),
      bottom: Math.max(...ys),
    },
  };
}

function contains(outer: Shape, inner: Shape): boolean {
  if (
    outer.bounds.left > inner.bounds.left ||
    outer.bounds.top > inner.bounds.top ||
    outer.bounds.right < inner.bounds.right ||
    outer.bounds.bottom < inner.bounds.bottom
  )
    return false;
  const cross = (a: Point, b: Point, c: Point) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const onSegment = (p: Point, a: Point, b: Point) =>
    Math.abs(cross(a, b, p)) < 1e-8 &&
    p.x >= Math.min(a.x, b.x) - 1e-8 &&
    p.x <= Math.max(a.x, b.x) + 1e-8 &&
    p.y >= Math.min(a.y, b.y) - 1e-8 &&
    p.y <= Math.max(a.y, b.y) + 1e-8;
  const inside = (p: Point) => {
    let result = false;
    for (let i = 0, j = outer.points.length - 1; i < outer.points.length; j = i++) {
      const a = outer.points[j],
        b = outer.points[i];
      if (onSegment(p, a, b)) return true;
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
        result = !result;
    }
    return result;
  };
  if (!inner.points.every(inside)) return false;
  const { left, top, right, bottom } = inner.bounds;
  const segmentEntersInterior = (a: Point, b: Point) => {
    let start = 0,
      end = 1;
    for (const [origin, delta, min, max] of [
      [a.x, b.x - a.x, left, right],
      [a.y, b.y - a.y, top, bottom],
    ]) {
      if (delta === 0) {
        if (!(origin > min && origin < max)) return false;
        continue;
      }
      const first = (min - origin) / delta,
        second = (max - origin) / delta;
      start = Math.max(start, Math.min(first, second));
      end = Math.min(end, Math.max(first, second));
      if (start >= end) return false;
    }
    const midpoint = (start + end) / 2;
    const x = a.x + (b.x - a.x) * midpoint,
      y = a.y + (b.y - a.y) * midpoint;
    return x > left && x < right && y > top && y < bottom;
  };
  if (
    outer.points.some((a, i) =>
      segmentEntersInterior(a, outer.points[(i + 1) % outer.points.length])
    )
  )
    return false;
  return true;
}

function overlaps(a: Shape, b: Shape): boolean {
  if (
    a.bounds.left >= b.bounds.right ||
    b.bounds.left >= a.bounds.right ||
    a.bounds.top >= b.bounds.bottom ||
    b.bounds.top >= a.bounds.bottom
  )
    return false;
  const triangleOverlap = (first: Point[], second: Point[]) => {
    for (const triangle of [first, second])
      for (let i = 0; i < 3; i++) {
        const p = triangle[i],
          q = triangle[(i + 1) % 3],
          axis = { x: -(q.y - p.y), y: q.x - p.x };
        const one = first.map((point) => point.x * axis.x + point.y * axis.y),
          two = second.map((point) => point.x * axis.x + point.y * axis.y);
        if (Math.min(...one) >= Math.max(...two) || Math.min(...two) >= Math.max(...one))
          return false;
      }
    return true;
  };
  return a.triangles.some((first) => b.triangles.some((second) => triangleOverlap(first, second)));
}

function visualShape(object: Entity | Triggerbox | Walkbox, scene: Scene): Shape | null {
  const { x: cameraX, y: cameraY } = scene.camera;
  if (object instanceof QuadObject) {
    const globalP = object.parallax ?? 1;
    // getVisualVertices applies vertex parallax; the renderer then offsets by global parallax.
    return makeShape(
      object
        .getVisualVertices()
        .map(({ x, y }) => ({ x: x - cameraX * globalP, y: y - cameraY * globalP }))
    );
  }
  if (object instanceof Triggerbox) {
    const p = object.parallax ?? 1;
    return makeShape(object.poly.map(({ x, y }) => ({ x: x - cameraX * p, y: y - cameraY * p })));
  }
  if (object instanceof Walkbox) {
    return makeShape(object.poly.map(({ x, y }) => ({ x: x - cameraX, y: y - cameraY })));
  }
  const p = object.parallax ?? 1;
  const width = object.width,
    height = object.height;
  if (width <= 0 || height <= 0) return null;
  const left = object.x - width / 2 - cameraX * p;
  const top = object.y - height - cameraY * p;
  return makeShape([
    { x: left, y: top },
    { x: left + width, y: top },
    { x: left + width, y: top + height },
    { x: left, y: top + height },
  ]);
}

function colliderShape(object: Entity, scene: Scene): Shape | null {
  const p = object.parallax ?? 1;
  const width = object.colliderWidth,
    height = object.colliderHeight;
  if (!(width > 0 && height > 0)) return null;
  const left = object.x - width / 2 - scene.camera.x * p;
  const top = object.y - height - scene.camera.y * p;
  return makeShape([
    { x: left, y: top },
    { x: left + width, y: top },
    { x: left + width, y: top + height },
    { x: left, y: top + height },
  ]);
}

function visualMod(object: { components?: any[] }): VisualModComponent | undefined {
  return object.components?.find((component) => component?.type === 'VisualMod') as
    | VisualModComponent
    | undefined;
}

function hasActiveVisualMod(
  component: VisualModComponent | undefined
): component is VisualModComponent {
  return (
    !!component &&
    component.enabled !== false &&
    (component.blockExternal ||
      VISUAL_VALUE_KEYS.some((key) => {
        const value = component.modifiers?.[key];
        return typeof value === 'number' && Number.isFinite(value) && value !== 0;
      }))
  );
}

type Source = {
  object?: Entity | Triggerbox | Walkbox;
  component: VisualModComponent;
  shape?: Shape;
};

/** Resolves the active visual modifiers for each renderable entity in the scene. */
export function resolveVisualMods(scene: Scene): Map<Entity, VisualValues> {
  const sceneComponent = scene.components?.find(
    (component: any) => component?.type === 'VisualMod'
  ) as VisualModComponent | undefined;
  const sources: Source[] = [...scene.entities, ...scene.triggerboxes, ...(scene.walkbox || [])]
    .filter(
      (object) =>
        !object.disabled &&
        (object instanceof Triggerbox || object instanceof Walkbox || object.visible !== false) &&
        !(object instanceof QuadObject && object.box3dHidden)
    )
    .flatMap((object) => {
      const component = visualMod(object);
      if (!hasActiveVisualMod(component)) return [];
      const shape = visualShape(object, scene);
      return shape ? [{ object, component, shape }] : [];
    });
  const rootSource = hasActiveVisualMod(sceneComponent) ? { component: sceneComponent } : undefined;
  if (!sources.length && !rootSource) return new Map();
  const targets = [
    ...new Set([...scene.entities, ...scene.pickupAnimations.map(({ entity }) => entity)]),
  ].filter(
    (entity): entity is Entity =>
      entity instanceof Entity &&
      entity.visible !== false &&
      !entity.disabled &&
      !(entity instanceof QuadObject && entity.box3dHidden)
  );
  const result = new Map<Entity, VisualValues>();
  for (const target of targets) {
    const targetShape = sources.length
      ? target instanceof QuadObject
        ? visualShape(target, scene)
        : target.colliderWidth > 0 && target.colliderHeight > 0
          ? colliderShape(target, scene)
          : visualShape(target, scene)
      : null;
    const ownMod = visualMod(target);
    if (ownMod?.blockExternal) continue;
    const active: Source[] = [];
    if (targetShape)
      for (const source of sources) {
        if (
          source.object !== target &&
          source.shape &&
          (target instanceof QuadObject || (target.colliderWidth > 0 && target.colliderHeight > 0)
            ? overlaps(source.shape, targetShape)
            : contains(source.shape, targetShape))
        )
          active.push(source);
      }
    if (rootSource) active.push(rootSource);
    const blockers = active.filter(({ component }) => component?.blockExternal);
    const applied = blockers.length ? blockers : active;
    if (!applied.length) continue;
    const values: VisualValues = {
      opacity: target.runtimeOpacity ?? target.opacity,
      blur: target.blur,
      brightness: target.brightness,
      saturation: target.saturation,
      contrast: target.contrast,
      hueShift: target.hueShift,
    };
    for (const { component } of applied)
      for (const key of VISUAL_VALUE_KEYS) {
        const value = component?.modifiers?.[key];
        if (typeof value === 'number' && Number.isFinite(value))
          values[key] +=
            key === 'opacity' || key === 'brightness' || key === 'saturation' || key === 'contrast'
              ? value / 100
              : value;
      }
    values.opacity = Math.max(0, Math.min(1, values.opacity));
    values.blur = Math.max(0, values.blur);
    values.brightness = Math.max(0, values.brightness);
    values.saturation = Math.max(0, values.saturation);
    values.contrast = Math.max(0, values.contrast);
    values.hueShift = ((values.hueShift % 360) + 360) % 360;
    if (VISUAL_VALUE_KEYS.some((key) => values[key] !== target[key])) result.set(target, values);
  }
  return result;
}
