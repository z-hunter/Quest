import React, { act } from 'react';
import { Window } from 'happy-dom';
import { afterAll, describe, expect, it, onTestFinished, vi } from 'vitest';

const domWindow = new Window();
Object.assign(globalThis, {
  window: domWindow,
  document: domWindow.document,
  HTMLElement: domWindow.HTMLElement,
  HTMLInputElement: domWindow.HTMLInputElement,
  HTMLTextAreaElement: domWindow.HTMLTextAreaElement,
  Event: domWindow.Event,
  Node: domWindow.Node,
  Text: domWindow.Text,
  requestAnimationFrame: domWindow.requestAnimationFrame.bind(domWindow),
  cancelAnimationFrame: domWindow.cancelAnimationFrame.bind(domWindow),
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: domWindow.localStorage,
});
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: domWindow.navigator,
});

const { createRoot } = await import('react-dom/client');
const { Game } = await import('../../src/core/Game');
const { useEditorStore } = await import('../../src/store/editorStore');
const { PropertiesPanel } = await import('../../src/components/editor/properties/PropertiesPanel');
const { HierarchyPanel } = await import('../../src/components/editor/HierarchyPanel');

afterAll(() => domWindow.happyDOM.close());

async function renderActorPanels() {
  const initialEditorState = useEditorStore.getState();
  const previousGame = Game.instance;
  const mockObject: any = {
    name: 'npc_guard',
    type: 'Actor',
    x: 100,
    y: 200,
    components: [],
  };

  const mockScene: any = {
    id: 'test_scene',
    entities: [mockObject],
    walkbox: [],
    triggerboxes: [],
    folders: [],
    camera: { x: 0, y: 0 },
    getEntityParserNote: vi.fn().mockReturnValue(''),
  };

  const mockGame: any = {
    settings: { editor: { uiScale: 1 } },
    sceneManager: { currentScene: mockScene },
    editor: {
      selectedObject: mockObject,
      saveUndoState: vi.fn(),
    },
    textAssets: {
      readObjectAssetById: vi.fn().mockResolvedValue(null),
      getResolvedObjectAssetField: vi.fn().mockReturnValue(''),
      getResolvedObjectField: vi.fn().mockReturnValue(''),
      getObjectAssetProjectPath: vi.fn().mockReturnValue(''),
    },
    showMessage: vi.fn(),
  };

  Game.instance = mockGame;

  useEditorStore.getState().selectObjects(['Actor:npc_guard'], 'npc_guard', 'Actor');

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
    Game.instance = previousGame;
    useEditorStore.setState(initialEditorState);
  });
  await act(async () => {
    root.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(PropertiesPanel),
        React.createElement(HierarchyPanel)
      )
    );
  });

  return { container, mockObject };
}

describe('PropertiesPanel and hierarchy updates', () => {
  it('updates lock and disabled indicators immediately without changing the selection', async () => {
    const { container, mockObject } = await renderActorPanels();
    const row = () => container.querySelector<HTMLElement>('[data-hierarchy-name="npc_guard"]')!;
    const opacity = () => row().querySelector('.hierarchy-id-text')!.parentElement!.style.opacity;
    const toggle = (title: string) =>
      act(() => {
        container.querySelector<HTMLInputElement>(`input[title="${title}"]`)!.click();
      });

    expect(row().textContent).not.toContain('🔒');
    expect(opacity()).toBe('1');
    toggle('Alt-L');
    expect(mockObject.locked).toBe(true);
    expect(row().textContent).toContain('🔒');
    toggle('Alt-D');
    expect(mockObject.disabled).toBe(true);
    expect(opacity()).toBe('0.5');

    toggle('Alt-L');
    toggle('Alt-D');
    expect(row().textContent).not.toContain('🔒');
    expect(opacity()).toBe('1');
    expect(useEditorStore.getState().selectedObjectId).toBe('npc_guard');
  });

  it('dynamically updates header title when object id/name is changed', async () => {
    const { container, mockObject } = await renderActorPanels();
    const headerSpan = container.querySelector('.editor-header span');
    expect(headerSpan).not.toBeNull();
    expect(headerSpan?.textContent).toBe('ACTOR: npc_guard');

    // Find Identity ID input and change value
    const idInput = container.querySelector(
      '.properties-section-block[data-section="0"] input'
    ) as HTMLInputElement | null;
    expect(idInput).not.toBeNull();
    expect(idInput?.value).toBe('npc_guard');

    function setInputValue(input: HTMLInputElement, value: string) {
      const setter = Object.getOwnPropertyDescriptor(
        domWindow.HTMLInputElement.prototype,
        'value'
      )?.set;
      setter?.call(input, value);
      input.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
    }

    await act(async () => {
      // Simulate user typing and blur
      if (idInput) {
        setInputValue(idInput, 'npc_soldier');
        idInput.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
        idInput.dispatchEvent(new domWindow.Event('focusout', { bubbles: true }));
        idInput.dispatchEvent(new domWindow.Event('blur', { bubbles: false }));
      }
    });

    // Check that object name, store selectedObjectId, and panel header are all updated dynamically
    expect(mockObject.name).toBe('npc_soldier');
    expect(useEditorStore.getState().selectedObjectId).toBe('npc_soldier');
    expect(useEditorStore.getState().selectedObjectKeys).toEqual(['Actor:npc_soldier']);
    expect(headerSpan?.textContent).toBe('ACTOR: npc_soldier');
  });

  it('rejects whitespace-only rename and preserves existing selection and object name', async () => {
    const mockObject: any = {
      name: 'npc_guard',
      type: 'Actor',
      x: 100,
      y: 200,
      components: [],
    };

    const mockScene: any = {
      id: 'test_scene',
      entities: [mockObject],
      walkbox: [],
      triggerboxes: [],
      folders: [],
      camera: { x: 0, y: 0 },
      getEntityParserNote: vi.fn().mockReturnValue(''),
      renameObject: vi.fn(),
    };

    const mockGame: any = {
      settings: { editor: { uiScale: 1 } },
      sceneManager: { currentScene: mockScene },
      editor: {
        selectedObject: mockObject,
        saveUndoState: vi.fn(),
      },
      textAssets: {
        readObjectAssetById: vi.fn().mockResolvedValue(null),
        getResolvedObjectAssetField: vi.fn().mockReturnValue(''),
        getResolvedObjectField: vi.fn().mockReturnValue(''),
        getObjectAssetProjectPath: vi.fn().mockReturnValue(''),
      },
      showMessage: vi.fn(),
    };

    Game.instance = mockGame;

    useEditorStore.getState().selectObjects(['Actor:npc_guard'], 'npc_guard', 'Actor');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(PropertiesPanel));
    });

    const idInput = container.querySelector(
      '.properties-section-block[data-section="0"] input'
    ) as HTMLInputElement | null;
    expect(idInput).not.toBeNull();

    function setInputValue(input: HTMLInputElement, value: string) {
      const setter = Object.getOwnPropertyDescriptor(
        domWindow.HTMLInputElement.prototype,
        'value'
      )?.set;
      setter?.call(input, value);
      input.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
    }

    await act(async () => {
      if (idInput) {
        setInputValue(idInput, '   ');
        idInput.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
        idInput.dispatchEvent(new domWindow.Event('blur', { bubbles: false }));
      }
    });

    expect(mockObject.name).toBe('npc_guard');
    expect(useEditorStore.getState().selectedObjectId).toBe('npc_guard');
    expect(useEditorStore.getState().selectedObjectKeys).toEqual(['Actor:npc_guard']);

    await act(async () => {
      root.unmount();
      container.remove();
    });
  });

  it('migrates text asset before completing rename and preserves existing name if migration fails', async () => {
    const mockObject: any = {
      name: 'npc_guard',
      type: 'Actor',
      x: 100,
      y: 200,
      components: [],
    };

    const mockScene: any = {
      id: 'test_scene',
      entities: [mockObject],
      walkbox: [],
      triggerboxes: [],
      folders: [],
      camera: { x: 0, y: 0 },
      getEntityParserNote: vi.fn().mockReturnValue(''),
      renameObject: vi.fn((obj: any, name: string) => {
        obj.name = name;
      }),
    };

    const duplicateMock = vi.fn().mockRejectedValue(new Error('Disk write failed'));

    const mockGame: any = {
      settings: { editor: { uiScale: 1 } },
      sceneManager: { currentScene: mockScene },
      editor: {
        selectedObject: mockObject,
        saveUndoState: vi.fn(),
      },
      textAssets: {
        readObjectAssetById: vi.fn().mockResolvedValue(null),
        getResolvedObjectAssetField: vi.fn().mockReturnValue(''),
        getResolvedObjectField: vi.fn().mockReturnValue(''),
        getObjectAssetProjectPath: vi.fn().mockReturnValue(''),
        duplicateObjectAssetIfExists: duplicateMock,
      },
      showMessage: vi.fn(),
    };

    Game.instance = mockGame;

    useEditorStore.getState().selectObjects(['Actor:npc_guard'], 'npc_guard', 'Actor');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(PropertiesPanel));
    });

    const idInput = container.querySelector(
      '.properties-section-block[data-section="0"] input'
    ) as HTMLInputElement | null;

    function setInputValue(input: HTMLInputElement, value: string) {
      const setter = Object.getOwnPropertyDescriptor(
        domWindow.HTMLInputElement.prototype,
        'value'
      )?.set;
      setter?.call(input, value);
      input.dispatchEvent(new domWindow.Event('input', { bubbles: true }));
    }

    await act(async () => {
      if (idInput) {
        setInputValue(idInput, 'npc_commander');
        idInput.dispatchEvent(new domWindow.Event('change', { bubbles: true }));
        idInput.dispatchEvent(new domWindow.Event('focusout', { bubbles: true }));
        idInput.dispatchEvent(new domWindow.Event('blur', { bubbles: false }));
      }
    });

    // Duplicate was attempted
    expect(duplicateMock).toHaveBeenCalledWith('npc_guard', 'npc_commander');
    // But since migration failed, name and scene.renameObject was not applied
    expect(mockObject.name).toBe('npc_guard');
    expect(useEditorStore.getState().selectedObjectId).toBe('npc_guard');

    await act(async () => {
      root.unmount();
      container.remove();
    });
  });
});
