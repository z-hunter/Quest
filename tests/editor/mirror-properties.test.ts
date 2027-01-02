import React, { act, useRef, useState } from 'react';
import { Window } from 'happy-dom';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { QuadObject } from '../../src/entities/QuadObject';
import { resolveMirrorViewport } from '../../src/graphics/MirrorViewport';
import { createSceneFixture } from '../fixtures/sceneFactory';

const domWindow = new Window();
Object.assign(globalThis, {
  window: domWindow,
  document: domWindow.document,
  HTMLElement: domWindow.HTMLElement,
  HTMLInputElement: domWindow.HTMLInputElement,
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
const { useNumericScrubbing } =
  await import('../../src/components/editor/properties/propertiesUtils');

afterAll(() => domWindow.happyDOM.close());

describe('Mirror editor controls', () => {
  it('offers one Mirror only on Static and Quad hosts', () => {
    const fixture = createSceneFixture();
    const host = fixture.addEntity('mirror');
    function optionsFor(type: string, components: any[] = []) {
      host.components = components;
      const container = document.createElement('div');
      const root = createRoot(container);
      function Wrapper() {
        return React.createElement(
          PropertiesContext.Provider,
          {
            value: {
              game: fixture.game,
              obj: host,
              selectedObjectType: type,
              setSectionRef: () => () => {},
              incrementObjectVersion: () => {},
            } as any,
          },
          React.createElement(SectionComponents)
        );
      }
      act(() => root.render(React.createElement(Wrapper)));
      const addButton = container.querySelector<HTMLElement>(
        '.properties-section-actions .custom-select-trigger'
      );
      act(() => addButton?.click());
      const options = Array.from(container.querySelectorAll('.custom-option')).map((option) =>
        option.textContent?.trim()
      );
      act(() => root.unmount());
      return options;
    }

    expect(optionsFor('Actor')).not.toContain('Mirror');
    expect(optionsFor('Static', [{ type: 'Mirror' }])).not.toContain('Mirror');
    expect(optionsFor('Quad')).toContain('Mirror');
  });

  it('enables, edits, and resets the wet surface settings', async () => {
    const fixture = createSceneFixture();
    const host = fixture.addEntity('mirror', {
      components: [{ type: 'Mirror', wetSurface: { enabled: false } }],
    });
    host.scene = fixture.scene;
    const component = host.components[0] as any;
    let mapPicker: ((file: string) => void) | null = null;
    (fixture.game as any).openFileBrowser = vi.fn(
      (_mode: string, _directory: string, callback: (file: string) => void) => {
        mapPicker = callback;
      }
    );
    let mapStatus: any = { distortion: 'builtin', wetness: 'loading', warning: null };
    (fixture.scene as any).renderer = { getMirrorMapStatus: () => mapStatus };
    function Wrapper() {
      const [, setVersion] = useState(0);
      const panelRef = useRef<HTMLDivElement>(null);
      useNumericScrubbing(panelRef);
      return React.createElement(
        'div',
        { ref: panelRef },
        React.createElement(
          PropertiesContext.Provider,
          {
            value: {
              game: fixture.game,
              obj: host,
              selectedObjectType: 'Static',
              setSectionRef: () => () => {},
              incrementObjectVersion: () => setVersion((n) => n + 1),
            } as any,
          },
          React.createElement(SectionComponents)
        )
      );
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => root.render(React.createElement(Wrapper)));
    const wetToggle = container.querySelector<HTMLInputElement>('input[aria-label="Wet Surface"]')!;
    expect(wetToggle.checked).toBe(false);
    expect(
      Array.from(container.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Reset'
      )
    ).toBe(false);
    act(() => wetToggle.click());
    expect(component.wetSurface.enabled).toBe(true);
    const reset = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Reset'
    )!;
    expect(reset).not.toBeNull();
    const wetControlOrder = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[aria-label]')
    )
      .map((input) => input.getAttribute('aria-label'))
      .filter(
        (name) =>
          name === 'Wet Surface' ||
          [
            'Reflection opacity',
            'Blur X',
            'Blur Y',
            'Distortion X',
            'Distortion Y',
            'Distortion scale U',
            'Distortion scale V',
            'Wetness scale U',
            'Wetness scale V',
          ].includes(name ?? '')
      );
    expect(wetControlOrder).toEqual([
      'Wet Surface',
      'Reflection opacity',
      'Blur X',
      'Blur Y',
      'Distortion X',
      'Distortion Y',
      'Distortion scale U',
      'Distortion scale V',
      'Wetness scale U',
      'Wetness scale V',
    ]);
    const wetFields = new Set([
      'Wet Surface',
      'Reflection opacity',
      'Blur X',
      'Blur Y',
      'Distortion X',
      'Distortion Y',
      'Distortion scale U',
      'Distortion scale V',
      'Wetness scale U',
      'Wetness scale V',
    ]);
    const wetLabels = [
      ...Array.from(container.querySelectorAll<HTMLInputElement>('input[aria-label]'))
        .filter((input) => wetFields.has(input.getAttribute('aria-label') ?? ''))
        .map((input) => input.closest('label'))
        .filter((label): label is HTMLLabelElement => !!label),
      ...Array.from(container.querySelectorAll('button[aria-label^="Browse "]'))
        .map((button) => button.closest('.e-row')?.querySelector('label'))
        .filter((label): label is HTMLLabelElement => !!label),
    ];
    expect(wetLabels.length).toBeGreaterThan(0);
    expect(
      wetLabels.every((label) => label.dataset.tooltipFixed === 'true' && !!label.title.trim())
    ).toBe(true);
    const preset = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Wet Asphalt')
    );
    expect(preset).toBeUndefined();
    expect(component.wetSurface).toMatchObject({
      enabled: true,
      reflectionOpacity: 0.45,
      blurY: 6,
    });
    const scale = container.querySelector<HTMLInputElement>('input[aria-label="Wetness scale U"]')!;
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')!.set!.call(
        scale,
        '2'
      );
      scale.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
      scale.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.wetSurface.wetnessScaleU).toBe(2);
    expect(component.wetSurface.wetnessScaleV).toBe(1);
    const scrubReflection = (modifier: 'ctrlKey' | 'shiftKey') => {
      const label = container
        .querySelector<HTMLInputElement>('input[aria-label="Reflection opacity"]')!
        .closest('label')!;
      act(() => {
        label.dispatchEvent(
          new domWindow.MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 10 })
        );
        document.dispatchEvent(
          new domWindow.MouseEvent('mousemove', { [modifier]: true, clientX: 16 })
        );
        document.dispatchEvent(new domWindow.MouseEvent('mouseup'));
      });
    };
    scrubReflection('ctrlKey');
    expect(component.wetSurface.reflectionOpacity).toBeCloseTo(0.55);
    scrubReflection('shiftKey');
    expect(component.wetSurface.reflectionOpacity).toBeCloseTo(0.551);
    const mapSelect = container.querySelector<HTMLSelectElement>(
      'select[aria-label="wetnessMap"]'
    )!;
    act(() => {
      mapSelect.value = 'custom';
      mapSelect.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect((fixture.game as any).openFileBrowser).toHaveBeenCalledTimes(1);
    act(() =>
      container.querySelector<HTMLButtonElement>('button[aria-label="Browse wetnessMap"]')!.click()
    );
    expect((fixture.game as any).openFileBrowser).toHaveBeenCalledWith(
      'load',
      'public',
      expect.any(Function),
      '.png,.jpg,.jpeg'
    );
    act(() => mapPicker?.('maps/asphalt.png'));
    expect(component.wetSurface.wetnessMap).toBe('maps/asphalt.png');
    mapStatus = { distortion: 'builtin', wetness: 'fallback', warning: 'wetness map failed' };
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 550));
    });
    expect(container.textContent).toContain(
      'Unavailable; using built-in map. Saved path: maps/asphalt.png'
    );
    act(() => reset.click());
    expect(component.wetSurface).toMatchObject({
      enabled: true,
      wetnessMap: 'builtin',
      wetnessScaleU: 1,
      wetnessScaleV: 1,
      reflectionOpacity: 0.45,
      blurY: 6,
    });
    expect(
      Array.from(container.querySelectorAll('button')).some(
        (button) => button.textContent?.trim() === 'Reset'
      )
    ).toBe(true);
    expect(wetToggle.checked).toBe(true);
    act(() => root.unmount());
    container.remove();
  });

  it('warns when a linked viewport target is deleted', () => {
    const fixture = createSceneFixture();
    const host = fixture.addEntity('mirror', {
      components: [{ type: 'Mirror', viewport: { kind: 'linked', targetName: 'target' } }],
    });
    const target = fixture.addEntity('target');
    function Wrapper() {
      const [, setVersion] = useState(0);
      return React.createElement(
        PropertiesContext.Provider,
        {
          value: {
            game: fixture.game,
            obj: host,
            selectedObjectType: 'Static',
            setSectionRef: () => () => {},
            incrementObjectVersion: () => setVersion((n) => n + 1),
          } as any,
        },
        React.createElement(SectionComponents)
      );
    }
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(React.createElement(Wrapper)));
    expect(container.textContent).not.toContain('Mirror viewport target was not found.');
    act(() => fixture.scene.removeEntity(target));
    act(() => root.unmount());
    const nextRoot = createRoot(container);
    act(() => nextRoot.render(React.createElement(Wrapper)));
    expect(container.textContent).toContain('Mirror viewport target was not found.');
    act(() => nextRoot.unmount());
  });

  it('rejects cyclic Quad bindings at runtime and shows no missing-target warning', () => {
    const fixture = createSceneFixture();
    const host = fixture.addEntity('mirror', {
      components: [
        {
          type: 'Mirror',
          viewport: {
            kind: 'manual',
            vertices: Array.from({ length: 4 }, () => ({ x: 0, y: 0, p: 1 })),
          },
        },
      ],
    });
    const first = new QuadObject(fixture.game, 'first');
    const second = new QuadObject(fixture.game, 'second');
    fixture.scene.addEntity(first);
    fixture.scene.addEntity(second);
    const component = host.components[0] as any;
    component.viewport.vertices[0].binding = { type: 'vertex', targetName: first.name, index: 0 };
    first.vertices[0].binding = { type: 'vertex', targetName: second.name, index: 0 };
    second.vertices[0].binding = { type: 'vertex', targetName: first.name, index: 0 };
    expect(
      resolveMirrorViewport(component, fixture.scene, {
        center: { x: 320, y: 180 },
        camera: { x: 0, y: 0 },
        zoom: 1,
      })
    ).toBeNull();
    function Wrapper() {
      return React.createElement(
        PropertiesContext.Provider,
        {
          value: {
            game: fixture.game,
            obj: host,
            selectedObjectType: 'Static',
            setSectionRef: () => () => {},
            incrementObjectVersion: () => {},
          } as any,
        },
        React.createElement(SectionComponents)
      );
    }
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(React.createElement(Wrapper)));
    expect(container.textContent).toContain('first');
    expect(container.textContent).toContain('second');
    expect(container.textContent).toContain('Mirror viewport contains a cyclic Quad binding.');
    act(() => root.unmount());
  });

  it('warns when a linked Quad viewport target has cyclic bindings', () => {
    const fixture = createSceneFixture();
    const host = fixture.addEntity('mirror', {
      components: [{ type: 'Mirror', viewport: { kind: 'linked', targetName: 'first' } }],
    });
    const first = new QuadObject(fixture.game, 'first');
    const second = new QuadObject(fixture.game, 'second');
    fixture.scene.addEntity(first);
    fixture.scene.addEntity(second);
    first.vertices[0].binding = { type: 'vertex', targetName: second.name, index: 0 };
    second.vertices[0].binding = { type: 'vertex', targetName: first.name, index: 0 };
    function Wrapper() {
      return React.createElement(
        PropertiesContext.Provider,
        {
          value: {
            game: fixture.game,
            obj: host,
            selectedObjectType: 'Static',
            setSectionRef: () => () => {},
            incrementObjectVersion: () => {},
          } as any,
        },
        React.createElement(SectionComponents)
      );
    }
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(React.createElement(Wrapper)));
    expect(container.textContent).toContain('Mirror viewport contains a cyclic Quad binding.');
    act(() => root.unmount());
  });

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
    expect(container.textContent).not.toContain('Mirror viewport target was not found.');
    expect(container.textContent).not.toContain('Mirror viewport contains a cyclic Quad binding.');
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
      'input[aria-label="Mirror reflected sprite scale"]'
    )!;
    expect(reflectionScale.value).toBe('1');
    expect(reflectionScale.min).toBe('0.01');
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')?.set?.call(
        reflectionScale,
        '1.5'
      );
      reflectionScale.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
      reflectionScale.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.reflectionScale).toBe(1.5);
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')?.set?.call(
        reflectionScale,
        '0.01'
      );
      reflectionScale.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
      reflectionScale.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.reflectionScale).toBe(0.01);
    const invertDepth = container.querySelector<HTMLInputElement>(
      'input[aria-label="Invert depth scaling"]'
    )!;
    expect(invertDepth.checked).toBe(false);
    act(() => invertDepth.click());
    expect(component.invertDepthScaling).toBe(true);
    const distanceFade = container.querySelector<HTMLInputElement>(
      'input[aria-label="Fade distant reflections"]'
    )!;
    expect(distanceFade.checked).toBe(false);
    expect(
      container.querySelector('input[aria-label="Mirror maximum source distance"]')
    ).toBeNull();
    act(() => distanceFade.click());
    expect(component.distanceFadeEnabled).toBe(true);
    const maxDistance = container.querySelector<HTMLInputElement>(
      'input[aria-label="Mirror maximum source distance"]'
    )!;
    expect(maxDistance.value).toBe('300');
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')?.set?.call(
        maxDistance,
        '450'
      );
      maxDistance.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
      maxDistance.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.maxDistancePx).toBe(450);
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
    for (const [field, checked] of [
      ['reflectActors', false],
      ['reflectStatics', false],
      ['reflectQuads', false],
    ] as const) {
      const control = Array.from(container.querySelectorAll('label'))
        .find((label) => label.textContent?.includes(field))
        ?.querySelector<HTMLInputElement>('input[type="checkbox"]');
      expect(control).toBeDefined();
      act(() => control!.click());
      expect(component[field]).toBe(checked);
    }
    const renderScale = Array.from(container.querySelectorAll('select')).find((select) =>
      Array.from(select.options).some((option) => option.value === '0.5')
    )!;
    act(() => {
      renderScale.value = '0.5';
      renderScale.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
    });
    expect(component.renderScale).toBe(0.5);
    const heightOffset = Array.from(container.querySelectorAll('label'))
      .find((label) => label.textContent?.includes('Bound height offset'))
      ?.parentElement?.querySelector<HTMLInputElement>('input[type="number"]');
    expect(heightOffset).toBeDefined();
    act(() => {
      Object.getOwnPropertyDescriptor(domWindow.HTMLInputElement.prototype, 'value')?.set?.call(
        heightOffset,
        '2.5'
      );
      heightOffset!.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
    });
    expect(component.heightOffset).toBe(2.5);
    expect(
      resolveMirrorViewport(component, fixture.scene, {
        center: { x: 320, y: 180 },
        camera: { x: 0, y: 0 },
        zoom: 1,
      })
    ).not.toBeNull();
    expect(container.textContent).not.toContain('Mirror viewport contains a cyclic Quad binding.');
    expect(container.textContent).toContain('Bound height offset');
    act(() => {
      root.unmount();
      container.remove();
    });
  });
});
