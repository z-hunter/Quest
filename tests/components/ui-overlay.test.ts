import React, { act } from 'react';
import { Window } from 'happy-dom';
import { describe, expect, it, vi } from 'vitest';
import { Game } from '../../src/core/Game';
import { useEditorStore } from '../../src/store/editorStore';
import type { SceneEditor } from '../../src/tools/SceneEditor';
import { EditorUI } from '../../src/tools/editor/EditorUI';

vi.mock('../../src/components/ConsoleOverlay', () => ({ ConsoleOverlay: () => null }));
vi.mock('../../src/components/inventory/InventoryEntityCanvas', () => ({
  InventoryEntityCanvas: () => null,
}));

describe('UIOverlay', () => {
  it('keeps command input focused when opening the editor with the console open', async () => {
    const domWindow = new Window();
    vi.stubGlobal('window', domWindow);
    vi.stubGlobal('document', domWindow.document);
    vi.stubGlobal('Element', domWindow.Element);
    vi.stubGlobal('HTMLElement', domWindow.HTMLElement);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const { createRoot } = await import('react-dom/client');
    const { UIOverlay } = await import('../../src/components/UIOverlay');
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const initialEditorState = useEditorStore.getState();
    let notifyConsole = () => {};
    const gameConsole = {
      isOpen: false,
      isClosedModal: false,
      subscribe(listener: () => void) {
        notifyConsole = listener;
        return () => {};
      },
    };
    const game: Game = Object.assign(Object.create(Game.prototype), {
      editorModeRequest: 0,
      requestedEditorMode: 'game',
      console: gameConsole,
      sceneManager: { currentScene: null, activateCurrentSceneScripts: vi.fn() },
      getInventoryPreviewEntity: () => null,
      subscribeInventoryUi: () => () => {},
    });
    const editor = {
      game,
      enabled: false,
      selectObject: vi.fn(),
      toggle: () => editorUI.toggle(),
    };
    const editorUI = new EditorUI(editor as unknown as SceneEditor);
    Object.assign(game, { editor });

    try {
      act(() => root.render(React.createElement(UIOverlay, { game })));
      const input = container.querySelector<HTMLInputElement>('#parser-input')!;
      act(() => {
        gameConsole.isOpen = true;
        notifyConsole();
      });
      expect(document.activeElement).toBe(input);

      act(() => {
        game.setEditorMode('scene-editor');
      });
      expect(document.documentElement.dataset.questMode).toBe('scene-editor');
      expect(input.disabled).toBe(false);
      expect(document.activeElement).toBe(input);

      act(() => {
        gameConsole.isOpen = false;
        notifyConsole();
      });
      expect(input.disabled).toBe(true);

      act(() => {
        game.setEditorMode('game');
      });
      expect(input.disabled).toBe(false);
    } finally {
      act(() => root.unmount());
      useEditorStore.setState(initialEditorState);
      await domWindow.happyDOM.close();
      vi.unstubAllGlobals();
    }
  });
});
