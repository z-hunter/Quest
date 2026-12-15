import React, { act } from 'react';
import { Window } from 'happy-dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { Game } from '../../src/core/Game';
import { useEditorStore } from '../../src/store/editorStore';
import type { SceneEditor } from '../../src/tools/SceneEditor';
import { EditorUI } from '../../src/tools/editor/EditorUI';

vi.mock('../../src/components/ConsoleOverlay', () => ({ ConsoleOverlay: () => null }));
vi.mock('../../src/components/inventory/InventoryEntityCanvas', () => ({
  InventoryEntityCanvas: () => null,
}));

async function renderOverlay() {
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
  onTestFinished(async () => {
    act(() => root.unmount());
    useEditorStore.setState(initialEditorState);
    await domWindow.happyDOM.close();
    vi.unstubAllGlobals();
  });
  act(() => root.render(React.createElement(UIOverlay, { game })));
  return { game, container, gameConsole, notifyConsole };
}

describe('UIOverlay', () => {
  it('cancels a failed file browser request, keeps the UI mounted and allows retry', async () => {
    vi.doMock('../../src/components/FileBrowser', () => {
      throw new Error('File browser chunk unavailable');
    });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => {
      vi.doUnmock('../../src/components/FileBrowser');
      logError.mockRestore();
    });
    const { game, container } = await renderOverlay();
    const input = container.querySelector('#parser-input');
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const cancelSecondRequest = vi.fn();

    await act(async () => {
      game.openFileBrowser('save', 'public/scenes', onConfirm, '.json', 'Save As', onCancel);
      game.openFileBrowser(
        'load',
        'public/scenes',
        onConfirm,
        '.json',
        'Load',
        cancelSecondRequest
      );
      expect(cancelSecondRequest).toHaveBeenCalledOnce();
      expect(onCancel).not.toHaveBeenCalled();
    });
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith('Could not load file browser:', expect.any(Error));
    expect(container.querySelector('#parser-input')).toBe(input);
    expect(container.querySelector('.file-browser-modal')).toBeNull();
    expect(container.querySelector('.notification-toast')?.textContent).toContain('Could not open');

    vi.doMock('../../src/components/FileBrowser', () => ({
      FileBrowser: ({ onConfirm, title }: { onConfirm: (file: string) => void; title: string }) =>
        React.createElement('button', { onClick: () => onConfirm('room.json') }, title),
    }));
    await act(async () => {
      game.openFileBrowser('load', 'public/scenes', onConfirm, '.json', 'Load Scene', onCancel);
    });
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    const button = container.querySelector('button')!;
    expect(button.textContent).toBe('Load Scene');
    act(() => button.click());
    expect(onConfirm).toHaveBeenCalledWith('room.json');
    expect(onCancel).toHaveBeenCalledOnce();
    expect(container.querySelector('button')).toBeNull();
  });

  it('keeps command input focused when opening the editor with the console open', async () => {
    const { game, container, gameConsole, notifyConsole } = await renderOverlay();
    const editor = {
      game,
      enabled: false,
      selectObject: vi.fn(),
      toggle: () => editorUI.toggle(),
    };
    const editorUI = new EditorUI(editor as unknown as SceneEditor);
    Object.assign(game, { editor });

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
  });
});
