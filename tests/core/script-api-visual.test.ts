import { describe, expect, it } from 'vitest';
import { ScriptAPI } from '../../src/core/ScriptAPI';
import { createSceneFixture } from '../fixtures/sceneFactory';

describe('ScriptAPI Visual access', () => {
  it('sets entity values in engine units and patches one serialized VisualMod component', () => {
    const fixture = createSceneFixture();
    const entity = fixture.addEntity('lamp', {
      components: [{ type: 'VisualMod', modifiers: { brightness: -20 } }],
    });
    const api = new ScriptAPI(fixture.game as any);

    expect(api.setVisual('lamp', { opacity: 0.6, blur: 3, hueShift: 42 })).toBe(true);
    expect([entity.opacity, entity.blur, entity.hueShift]).toEqual([0.6, 3, 42]);
    expect(
      api.setVisualMod('lamp', {
        enabled: false,
        blockExternal: true,
        modifiers: { brightness: 15, blur: 2 },
      })
    ).toBe(true);
    expect(entity.components[0]).toMatchObject({
      type: 'VisualMod',
      enabled: false,
      blockExternal: true,
      modifiers: { brightness: 15, blur: 2 },
    });
    expect(entity.toJSON().components).toEqual(entity.components);
  });

  it('rejects unknown visual values, malformed patches, and targets without exactly one component', () => {
    const fixture = createSceneFixture();
    const entity = fixture.addEntity('plain');
    const api = new ScriptAPI(fixture.game as any);

    expect(api.setVisual('plain', { blur: Number.NaN })).toBe(false);
    expect(api.setVisual('plain', { fill: '#fff' } as any)).toBe(false);
    expect(api.setVisualMod('plain', { enabled: true })).toBe(false);
    entity.components = [{ type: 'VisualMod' }, { type: 'VisualMod' }] as any;
    expect(api.setVisualMod('plain', { enabled: false })).toBe(false);
  });
});
