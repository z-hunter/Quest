import React, { act } from 'react';
import { Window } from 'happy-dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { Game } from '../../src/core/Game';
import { useEditorStore } from '../../src/store/editorStore';
import type { SceneEditor } from '../../src/tools/SceneEditor';
import { EditorUI } from '../../src/tools/editor/EditorUI';
import { createSceneFixture } from '../fixtures/sceneFactory';
import { ComponentSystem } from '../../src/systems/ComponentSystem';

vi.mock('../../src/components/ConsoleOverlay', () => ({ ConsoleOverlay: () => null }));
vi.mock('../../src/components/inventory/InventoryEntityCanvas', () => ({
  InventoryEntityCanvas: () => null,
}));

async function renderOverlay(fixture?: ReturnType<typeof createSceneFixture>) {
  const domWindow = new Window();
  vi.stubGlobal('window', domWindow);
  vi.stubGlobal('document', domWindow.document);
  vi.stubGlobal('Element', domWindow.Element);
  vi.stubGlobal('HTMLElement', domWindow.HTMLElement);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const { createRoot } = await import('react-dom/client');
  const { UIOverlay } = await import('../../src/components/UIOverlay');
  const { PlayerInventoryPanel } =
    await import('../../src/components/inventory/PlayerInventoryPanel');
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
    ...(fixture
      ? { inventoryManager: fixture.game.inventoryManager, textAssets: fixture.game.textAssets }
      : { getInventoryPreviewEntity: () => null, subscribeInventoryUi: () => () => {} }),
  });
  onTestFinished(async () => {
    act(() => root.unmount());
    useEditorStore.setState(initialEditorState);
    await domWindow.happyDOM.close();
    vi.unstubAllGlobals();
  });
  const commits = vi.fn();
  let checkInventory = () => {};
  if (fixture) {
    vi.spyOn(domWindow, 'setInterval').mockImplementation((callback, ms) => {
      expect(ms).toBe(500);
      checkInventory = callback as () => void;
      return 1;
    });
  }
  const profile = (id: string, children: React.ReactElement) =>
    React.createElement(React.Profiler, { id, onRender: commits, children });
  act(() =>
    root.render(
      React.createElement(
        React.Fragment,
        null,
        profile('overlay', React.createElement(UIOverlay, { game })),
        fixture && profile('panel', React.createElement(PlayerInventoryPanel, { game }))
      )
    )
  );
  commits.mockClear();
  return { game, container, gameConsole, notifyConsole, commits, checkInventory };
}

describe('UIOverlay', () => {
  it('clears the preview and slots together when a switch hides held items', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery', { groupID: '#cells' });
    const spare = fixture.addEntity('spare', { groupID: '#cells' });
    const sw = { type: 'Switch' as const, state: 1, groupId1: '#cells' };
    const trigger = fixture.addEntity('drawer', { components: [sw] });
    const manager = fixture.game.inventoryManager;
    manager.addInventoryEntity(player, battery);
    manager.addInventoryEntity(player, spare);
    const { game, container } = await renderOverlay(fixture);
    const apply = (state: 1 | 2) =>
      act(() => {
        ComponentSystem.applySwitchState(trigger, sw, fixture.scene, state);
      });
    act(() => game.openInventoryPreview(battery, 'Battery'));
    expect(container.querySelector('.inventory-preview-overlay')).not.toBeNull();
    const changed = vi.fn();
    const unsubscribe = game.subscribeInventoryUi(changed);
    onTestFinished(unsubscribe);

    apply(2);
    expect(container.querySelectorAll('.player-inventory-slot')).toHaveLength(0);
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(game.getInventoryPreviewText()).toBeNull();
    expect(changed).toHaveBeenCalledOnce();
    apply(2);
    expect(changed).toHaveBeenCalledOnce();
    apply(1);
    expect(container.querySelectorAll('.player-inventory-slot')).toHaveLength(2);
    expect(container.querySelector('.player-inventory-slot.is-active')).toBeNull();
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('also clears the overlay on a silent mutation after the renderer has reconciled the preview', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery');
    fixture.game.inventoryManager.addInventoryEntity(player, battery);
    const { game, container, checkInventory } = await renderOverlay(fixture);
    act(() => game.openInventoryPreview(battery));
    expect(container.querySelector('.inventory-preview-overlay')).not.toBeNull();
    battery.disabled = true;
    expect(game.getInventoryPreviewEntity()).toBeNull();
    act(checkInventory);
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(container.querySelector('.player-inventory-slot')).toBeNull();
    battery.disabled = false;
    act(checkInventory);
    expect(container.querySelector('.player-inventory-slot')).not.toBeNull();
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
  });

  it('ignores unchanged events and updates the overlay only for a different selection', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery');
    const { game, commits, container } = await renderOverlay(fixture);
    act(() => {
      game.inventoryManager.addInventoryEntity(player, battery);
    });
    expect(commits.mock.calls.map(([id]) => id)).toEqual(['panel']);
    commits.mockClear();
    act(() => game.inventoryManager.notifyInventoryUiChange());
    expect(commits).not.toHaveBeenCalled();
    act(() => game.openInventoryPreview(battery));
    expect(container.querySelector('.player-inventory-slot.is-active')).not.toBeNull();
    expect(container.querySelector('.inventory-preview-overlay')).not.toBeNull();
    commits.mockClear();
    act(() => game.inventoryManager.notifyInventoryUiChange());
    expect(commits).not.toHaveBeenCalled();
    act(() => {
      game.inventoryManager.removeEntityFromInventory(player, battery);
    });
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(container.querySelector('.player-inventory-slot')).toBeNull();
  });

  it('keeps the correct slot target and text when an item ID is reused', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery');
    fixture.game.inventoryManager.addInventoryEntity(player, battery);
    const { game, container, checkInventory } = await renderOverlay(fixture);
    const replacement = createSceneFixture().addEntity('battery');
    game.inventory = [replacement];
    act(checkInventory);
    const log = vi.spyOn(game, 'log').mockImplementation(() => {});
    const slot = container.querySelector<HTMLButtonElement>('.player-inventory-slot')!;
    act(() => slot.click());
    expect(game.getInventoryPreviewEntity()).toBe(replacement);
    fixture.textAssets.setObject('battery', { title: 'Cell', description: 'Fully charged' });
    act(() => game.inventoryManager.notifyInventoryUiChange());
    expect(slot.title).toBe('Cell');
    act(() => slot.click());
    expect(log).toHaveBeenLastCalledWith('Fully charged');
  });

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
