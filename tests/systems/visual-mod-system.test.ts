import { describe, expect, it } from 'vitest';
import { resolveVisualMods } from '../../src/systems/VisualModSystem';
import { QuadObject } from '../../src/entities/QuadObject';
import { Walkbox } from '../../src/entities/Walkbox';
import { createSceneFixture } from '../fixtures/sceneFactory';

const mod = (modifiers: Record<string, number>, extra = {}) => ({
  type: 'VisualMod',
  modifiers,
  ...extra,
});

describe('VisualModSystem', () => {
  it('uses positive-area polygon overlap for concave and coincident shapes, excluding edge touches', () => {
    const fixture = createSceneFixture();
    const zone = fixture.addTriggerbox('concave', { components: [mod({ brightness: 25 })] });
    zone.poly = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 10 },
      { x: 10, y: 10 },
      { x: 10, y: 30 },
      { x: 0, y: 30 },
    ];

    const inside = fixture.addEntity('inside');
    inside.x = 5;
    inside.y = 10;
    inside.colliderWidth = inside.width;
    inside.colliderHeight = inside.height;
    const outsideNotch = fixture.addEntity('notch');
    outsideNotch.x = 20;
    outsideNotch.y = 25;
    outsideNotch.colliderWidth = outsideNotch.width;
    outsideNotch.colliderHeight = outsideNotch.height;
    const touching = fixture.addEntity('touching');
    touching.x = 35;
    touching.y = 10;
    touching.colliderWidth = touching.width;
    touching.colliderHeight = touching.height;
    const coincident = fixture.addEntity('coincident');
    coincident.x = 5;
    coincident.y = 10;
    coincident.width = 10;
    coincident.height = 10;
    coincident.colliderWidth = 10;
    coincident.colliderHeight = 10;

    const result = resolveVisualMods(fixture.scene);
    expect(result.get(inside)?.brightness).toBe(1.25);
    expect(result.has(outsideNotch)).toBe(false);
    expect(result.has(touching)).toBe(false);
    expect(result.get(coincident)?.brightness).toBe(1.25);

    const sameShape = fixture.addTriggerbox('same-shape', {
      components: [mod({ saturation: -25 })],
    });
    sameShape.poly = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    const exact = fixture.addEntity('exact');
    exact.x = 5;
    exact.y = 10;
    exact.colliderWidth = 10;
    exact.colliderHeight = 10;
    expect(resolveVisualMods(fixture.scene).get(exact)?.saturation).toBe(0.75);
  });

  it('sums all blockers together and suppresses other sources when any blocker overlaps', () => {
    const fixture = createSceneFixture();
    fixture.addTriggerbox('ambient', { components: [mod({ brightness: 20 })] });
    fixture.addTriggerbox('blocked', {
      components: [mod({ brightness: -5 }, { blockExternal: true })],
    });
    const target = fixture.addEntity('target');
    target.x = 5;
    target.y = 10;
    target.colliderWidth = target.width;
    target.colliderHeight = target.height;
    expect(resolveVisualMods(fixture.scene).get(target)?.brightness).toBe(0.95);

    const secondBlocker = fixture.addTriggerbox('blocked2', {
      components: [mod({ brightness: 10 }, { blockExternal: true })],
    });
    secondBlocker.poly = [
      { x: 2, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 8 },
      { x: 2, y: 8 },
    ];
    expect(resolveVisualMods(fixture.scene).get(target)?.brightness).toBe(1.05);
  });

  it('keeps owner immunity while a disabled blocker stops affecting nearby targets', () => {
    const fixture = createSceneFixture();
    fixture.addTriggerbox('unmodified', { components: [] });
    fixture.addTriggerbox('ambient', { components: [mod({ brightness: 20 })] });
    const target = fixture.addEntity('protected', {
      components: [mod({}, { blockExternal: true })],
    });
    target.x = 5;
    target.y = 10;
    target.colliderWidth = target.width;
    target.colliderHeight = target.height;
    const neighbor = fixture.addEntity('neighbor');
    neighbor.x = target.x;
    neighbor.y = target.y;
    neighbor.colliderWidth = target.colliderWidth;
    neighbor.colliderHeight = target.colliderHeight;
    expect(resolveVisualMods(fixture.scene).has(target)).toBe(false);
    expect(resolveVisualMods(fixture.scene).has(neighbor)).toBe(false);
    (target.components[0] as any).enabled = false;
    const result = resolveVisualMods(fixture.scene);
    expect(result.has(target)).toBe(false);
    expect(result.get(neighbor)?.brightness).toBe(1.2);
  });

  it('applies Quad vertex parallax in screen space and ignores disabled components', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.x = 10;
    const zone = fixture.addTriggerbox('zone', { components: [mod({ saturation: -50 })] });
    zone.poly = [
      { x: 0, y: 0 },
      { x: 12, y: 0 },
      { x: 12, y: 12 },
      { x: 0, y: 12 },
    ];
    const quad = new QuadObject(fixture.game, 'parallax-quad');
    quad.parallax = 0;
    quad.vertices = [
      { x: 1, y: 1, p: 0 },
      { x: 11, y: 1, p: 0 },
      { x: 11, y: 11, p: 0 },
      { x: 1, y: 11, p: 0 },
    ];
    fixture.scene.addEntity(quad);
    expect(resolveVisualMods(fixture.scene).get(quad)?.saturation).toBe(0.5);
    zone.components[0] = { ...zone.components[0], enabled: false } as any;
    expect(resolveVisualMods(fixture.scene).has(quad)).toBe(false);
  });

  it('uses render bounds for sources and requires uncollided targets to fit inside the whole contour', () => {
    const fixture = createSceneFixture();
    const zone = fixture.addTriggerbox('u-shape', { components: [mod({ brightness: 20 })] });
    zone.poly = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 15, y: 20 },
      { x: 15, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 20 },
      { x: 0, y: 20 },
    ];
    const fits = fixture.addEntity('fits');
    fits.x = 2.5;
    fits.y = 5;
    fits.width = 5;
    fits.height = 5;
    const crossesNotch = fixture.addEntity('crosses-notch');
    crossesNotch.x = 10;
    crossesNotch.y = 18;
    crossesNotch.width = 16;
    crossesNotch.height = 16;
    expect(resolveVisualMods(fixture.scene).get(fits)?.brightness).toBe(1.2);
    expect(resolveVisualMods(fixture.scene).has(crossesNotch)).toBe(false);

    const renderSource = fixture.addEntity('render-source', {
      components: [mod({ saturation: -25 })],
    });
    renderSource.x = 30;
    renderSource.y = 30;
    renderSource.width = 2;
    renderSource.height = 2;
    const renderOnlyOverlap = fixture.addEntity('render-only-overlap');
    renderOnlyOverlap.x = 30;
    renderOnlyOverlap.y = 30;
    renderOnlyOverlap.width = 10;
    renderOnlyOverlap.height = 10;
    renderOnlyOverlap.colliderWidth = 10;
    renderOnlyOverlap.colliderHeight = 10;
    expect(resolveVisualMods(fixture.scene).get(renderOnlyOverlap)?.saturation).toBe(0.75);

    const colliderZone = fixture.addTriggerbox('collider-only-miss', {
      components: [mod({ contrast: 20 })],
    });
    colliderZone.poly = [
      { x: 34, y: 34 },
      { x: 36, y: 34 },
      { x: 36, y: 36 },
      { x: 34, y: 36 },
    ];
    const colliderTarget = fixture.addEntity('collider-target');
    colliderTarget.x = 40;
    colliderTarget.y = 40;
    colliderTarget.width = colliderTarget.height = 10;
    colliderTarget.colliderWidth = colliderTarget.colliderHeight = 2;
    expect(resolveVisualMods(fixture.scene).has(colliderTarget)).toBe(false);
  });

  it('applies a scene VisualMod globally and gives scene blockers precedence', () => {
    const fixture = createSceneFixture();
    (fixture.scene as any).components = [mod({ brightness: -10 })];
    const ambient = fixture.addEntity('ambient', { components: [mod({ brightness: 20 })] });
    ambient.x = 5;
    ambient.y = 10;
    ambient.width = ambient.height = 10;
    const target = fixture.addEntity('target');
    target.x = 5;
    target.y = 10;
    target.width = target.height = 10;
    target.colliderWidth = target.colliderHeight = 10;
    expect(resolveVisualMods(fixture.scene).get(target)?.brightness).toBeCloseTo(1.1);
    (fixture.scene as any).components = [mod({ brightness: -10 }, { blockExternal: true })];
    expect(resolveVisualMods(fixture.scene).get(target)?.brightness).toBe(0.9);
  });

  it('applies scene VisualMods on top of scripted runtime opacity', () => {
    const fixture = createSceneFixture();
    (fixture.scene as any).components = [mod({ brightness: -10 })];
    const entity = fixture.addEntity('entity');
    entity.opacity = 0.8;
    entity.runtimeOpacity = 0.3;
    const quad = new QuadObject(fixture.game, 'quad');
    quad.opacity = 0.7;
    quad.runtimeOpacity = 0.2;
    fixture.scene.addEntity(quad);

    const result = resolveVisualMods(fixture.scene);
    expect(result.get(entity)?.opacity).toBe(0.3);
    expect(result.get(entity)?.brightness).toBe(0.9);
    expect(result.get(quad)?.opacity).toBe(0.2);
    expect(result.get(quad)?.brightness).toBe(0.9);
  });

  it('projects Walkbox sources with the rendered P=1 camera offset', () => {
    const fixture = createSceneFixture();
    fixture.scene.camera.x = 10;
    const walkbox = new Walkbox([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]);
    walkbox.parallax = 0;
    walkbox.components = [mod({ hueShift: 25 })];
    fixture.scene.addWalkbox(walkbox);
    const target = fixture.addEntity('target');
    target.x = 5;
    target.y = 10;
    target.width = target.height = 10;
    expect(resolveVisualMods(fixture.scene).get(target)?.hueShift).toBe(25);
  });

  it('rejects a concave notch whose boundary enters the target through vertices on its edge', () => {
    const fixture = createSceneFixture();
    const zone = fixture.addTriggerbox('notch', { components: [mod({ brightness: 20 })] });
    zone.poly = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 20 },
      { x: 15, y: 20 },
      { x: 15, y: 5 },
      { x: 10, y: 10 },
      { x: 5, y: 5 },
      { x: 5, y: 20 },
      { x: 0, y: 20 },
    ];
    const target = fixture.addEntity('target');
    target.x = 10;
    target.y = 10;
    target.width = 16;
    target.height = 8;
    expect(resolveVisualMods(fixture.scene).has(target)).toBe(false);
  });
});
