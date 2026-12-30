import React, { act, useState } from 'react';
import { Window } from 'happy-dom';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createSceneFixture } from '../fixtures/sceneFactory';

const domWindow = new Window();
Object.assign(globalThis, {
  window: domWindow,
  document: domWindow.document,
  HTMLElement: domWindow.HTMLElement,
  Event: domWindow.Event,
  Node: domWindow.Node,
  Text: domWindow.Text,
  requestAnimationFrame: domWindow.requestAnimationFrame.bind(domWindow),
  cancelAnimationFrame: domWindow.cancelAnimationFrame.bind(domWindow),
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: domWindow.navigator });
const { createRoot } = await import('react-dom/client');
const { PropertiesContext } =
  await import('../../src/components/editor/properties/PropertiesContext');
const { SectionComponents } =
  await import('../../src/components/editor/properties/SectionComponents');

afterAll(() => domWindow.happyDOM.close());

describe('Mirror editor controls', () => {
  it('initializes editable manual corners from the host and supports a bound vertex', () => {
    const fixture = createSceneFixture();
    const host = fixture.addEntity('mirror');
    const linkedQuad = fixture.addEntity('optical_quad');
    linkedQuad.type = 'Quad';
    const component: any = {
      type: 'Mirror',
      viewport: { kind: 'linked', targetName: host.name },
      vertexMap: [0, 1, 2, 3],
      heightOffset: 0,
      reflectActors: true,
      reflectStatics: true,
      reflectQuads: true,
      renderScale: 1,
      reflectionScale: 1,
      updateMode: 'everyFrame',
    };
    host.components = [component];
    (fixture.game.editor as any).saveUndoState = vi.fn();
    function Wrapper() {
      const [, setVersion] = useState(0);
      const context = {
        game: fixture.game,
        obj: host,
        selectedObjectType: 'Static',
        setSectionRef: () => () => {},
        incrementObjectVersion: () => setVersion((n) => n + 1),
      };
      return React.createElement(
        PropertiesContext.Provider,
        { value: context as any },
        React.createElement(SectionComponents)
      );
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(React.createElement(Wrapper)));
    const target = Array.from(container.querySelectorAll('label')).find(
      (label) => label.textContent === 'Target'
    )!.parentElement!;
    act(() => target.querySelector<HTMLElement>('.custom-select-trigger')!.click());
    const filter = target.querySelector<HTMLInputElement>('input[placeholder="Filter..."]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')!.set!.call(
        filter,
        'OPTICAL'
      );
      filter.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
    });
    expect(component.viewport.targetName).toBe('mirror');
    expect(target.querySelectorAll('.custom-option')).toHaveLength(1);
    act(() => target.querySelector<HTMLElement>('.custom-option')!.click());
    expect(component.viewport.targetName).toBe('optical_quad');
    expect(component.vertexMap).toEqual([0, 1, 2, 3]);
    const opticalPlane = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Mirror optical plane"]'
    )!;
    expect(opticalPlane.value).toBe('carrier');
    act(() => {
      opticalPlane.value = 'edge:2';
      opticalPlane.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.opticalPlane).toEqual({ kind: 'viewportEdge', edge: 2 });
    act(() => {
      opticalPlane.value = 'quad:optical_quad';
      opticalPlane.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.opticalPlane).toEqual({ kind: 'linkedQuad', targetName: 'optical_quad' });
    act(() => {
      opticalPlane.value = 'carrier';
      opticalPlane.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.opticalPlane).toBeUndefined();
    const approachAxis = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Mirror approach axis"]'
    )!;
    expect(approachAxis.value).toBe('normal');
    act(() => {
      approachAxis.value = 'viewportV';
      approachAxis.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.approachAxis).toBe('viewportV');
    act(() => {
      approachAxis.value = 'edgeConvergence';
      approachAxis.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.approachAxis).toBe('edgeConvergence');
    act(() => {
      approachAxis.value = 'normal';
      approachAxis.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.approachAxis).toBeUndefined();
    const actorView = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Mirror actor view"]'
    )!;
    expect(actorView.value).toBe('reflectedObserver');
    act(() => {
      actorView.value = 'cameraObserver';
      actorView.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.actorView).toBe('cameraObserver');
    expect(
      container.querySelector<HTMLSelectElement>('select[aria-label="Mirror actor side mode"]')
        ?.disabled
    ).toBe(true);
    expect(
      container.querySelector<HTMLInputElement>('input[aria-label="Mirror actor profile angle"]')
        ?.disabled
    ).toBe(true);
    const actorSideMode = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Mirror actor side mode"]'
    )!;
    act(() => {
      actorView.value = 'apertureObserver';
      actorView.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.actorView).toBe('apertureObserver');
    act(() => {
      actorView.value = 'reflectedObserver';
      actorView.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
      actorSideMode.value = 'mirroredScreen';
      actorSideMode.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.actorView).toBeUndefined();
    expect(component.actorSideMode).toBe('mirroredScreen');
    const preserveAspect = container.querySelector<HTMLInputElement>(
      'input[aria-label="Preserve sprite proportions"]'
    )!;
    expect(preserveAspect.checked).toBe(false);
    act(() => {
      preserveAspect.click();
    });
    expect(component.preserveSpriteAspect).toBe(true);
    const reflectionScale = container.querySelector<HTMLInputElement>(
      'input[aria-label="Mirror reflection zoom"]'
    )!;
    expect(reflectionScale.value).toBe('1');
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')?.set?.call(
        reflectionScale,
        '1.5'
      );
      reflectionScale.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
      reflectionScale.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.reflectionScale).toBe(1.5);
    const registrationX = container.querySelector<HTMLInputElement>(
      'input[aria-label="Mirror registration offset X"]'
    )!;
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')?.set?.call(
        registrationX,
        '3.5'
      );
      registrationX.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
    });
    expect(component.registrationOffset).toEqual({ x: 3.5 });
    const viewport = Array.from(container.querySelectorAll('select')).find((select) =>
      Array.from(select.options).some((option) => option.value === 'manual')
    )!;
    act(() => {
      viewport.value = 'manual';
      viewport.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.viewport.kind).toBe('manual');
    expect(component.viewport.vertices).toHaveLength(4);
    expect(component.viewport.vertices[0]).toMatchObject({ x: -5, y: -10, p: 1 });
    const updateMode = Array.from(container.querySelectorAll('select')).find((select) =>
      Array.from(select.options).some((option) => option.value === 'fps15')
    )!;
    act(() => {
      updateMode.value = 'fps15';
      updateMode.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.updateMode).toBe('fps15');
    const binding = Array.from(container.querySelectorAll('select')).find((select) =>
      Array.from(select.options).some((option) => option.value === 'grid')
    )!;
    act(() => {
      binding.value = 'vertex';
      binding.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.viewport.vertices[0].binding).toMatchObject({
      type: 'vertex',
      targetName: 'mirror',
      index: 0,
    });
    expect(container.textContent).toContain('Bound height offset');
    act(() => {
      root.unmount();
      container.remove();
    });
  });
});
