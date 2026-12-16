import { describe, expect, it } from 'vitest';
import { setPortalPair } from '../../src/components/editor/properties/SectionComponents';

describe('Portal editor link setup', () => {
  it('rejects a self-link and preserves the existing data', () => {
    const portal = { targetSceneId: '', targetPortalId: '' };
    const result = setPortalPair('room', 'door', {}, portal, 'room', 'door', {}, {});

    expect(result.error).toContain('cannot target itself');
    expect(portal).toEqual({ targetSceneId: '', targetPortalId: '' });
  });

  it('does not replace a third Portal connection', () => {
    const source = { targetSceneId: '', targetPortalId: '' };
    const target = { targetSceneId: 'other', targetPortalId: 'door-c' };
    const result = setPortalPair('a', 'door-a', {}, source, 'b', 'door-b', {}, target);

    expect(result.error).toContain('already linked');
    expect(source).toEqual({ targetSceneId: '', targetPortalId: '' });
    expect(target).toEqual({ targetSceneId: 'other', targetPortalId: 'door-c' });
  });

  it('sets the back-reference and seeds matching State values from the source', () => {
    const source = {
      targetSceneId: '',
      targetPortalId: '',
    };
    const target = { targetSceneId: '', targetPortalId: '' };
    const sourceObject = {
      components: [
        { type: 'State', id: 'open', valueType: 'boolean', initialValue: false, value: true },
        { type: 'State', id: 'mode', valueType: 'string', initialValue: 'locked', value: 'open' },
      ],
    };
    const targetObject = {
      components: [
        { type: 'State', id: 'open', valueType: 'boolean', initialValue: false },
        { type: 'State', id: 'mode', valueType: 'number', initialValue: 1 },
      ],
    };

    const result = setPortalPair(
      'a',
      'door-a',
      sourceObject,
      source,
      'b',
      'door-b',
      targetObject,
      target
    );

    expect(source).toMatchObject({ targetSceneId: 'b', targetPortalId: 'door-b' });
    expect(target).toMatchObject({ targetSceneId: 'a', targetPortalId: 'door-a' });
    expect(targetObject.components[0]).toMatchObject({ initialValue: false, value: true });
    expect(result.copiedStates).toBe(1);
    expect(result.warnings).toContain('State "mode" has a different type on the target Portal.');

    sourceObject.components[0].initialValue = true;
    sourceObject.components[0].value = false;
    const retry = setPortalPair(
      'a',
      'door-a',
      sourceObject,
      source,
      'b',
      'door-b',
      targetObject,
      target
    );
    expect(retry.copiedStates).toBe(0);
    expect(targetObject.components[0]).toMatchObject({ initialValue: false, value: true });
  });
});
