import React, { act } from 'react';
import { Window } from 'happy-dom';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Game } from '../../src/core/Game';

vi.mock('../../src/components/inventory/InventoryEntityCanvas', () => ({
  InventoryEntityCanvas: () => null,
}));

const domWindow = new Window();
Object.assign(globalThis, {
  window: domWindow,
  document: domWindow.document,
  HTMLElement: domWindow.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { createRoot } = await import('react-dom/client');
const { PlayerInventoryPanel } =
  await import('../../src/components/inventory/PlayerInventoryPanel');

afterAll(() => domWindow.happyDOM.close());

describe('PlayerInventoryPanel', () => {
  it('updates immediately on inventory events and detects direct inventory mutations later', () => {
    const inventory: Array<{ name: string; disabled: boolean }> = [];
    let notifyInventoryUi = () => {};
    let runFallbackCheck = () => {};
    let previewEntity: (typeof inventory)[number] | null = null;
    const intervalSpy = vi.spyOn(domWindow, 'setInterval').mockImplementation((callback) => {
      runFallbackCheck = callback as () => void;
      return 1;
    });
    const clearIntervalSpy = vi.spyOn(domWindow, 'clearInterval').mockImplementation(() => {});
    const game = {
      inventory,
      inventoryManager: { notifyInventoryUiChange: () => notifyInventoryUi() },
      getInventoryPreviewEntity: () => previewEntity,
      subscribeInventoryUi: (listener: () => void) => {
        notifyInventoryUi = listener;
        return () => {
          notifyInventoryUi = () => {};
        };
      },
      textAssets: { getResolvedObjectField: () => null },
    } as unknown as Game;
    const container = document.createElement('div');
    const root = createRoot(container);

    try {
      act(() => root.render(React.createElement(PlayerInventoryPanel, { game })));
      expect(container.querySelectorAll('button')).toHaveLength(0);

      inventory.push({ name: 'key', disabled: false });
      act(() => notifyInventoryUi());
      expect(container.querySelectorAll('button')).toHaveLength(1);

      inventory.push({ name: 'map', disabled: false });
      act(() => runFallbackCheck());
      expect(container.querySelectorAll('button')).toHaveLength(2);

      previewEntity = inventory[1];
      act(() => notifyInventoryUi());
      expect(container.querySelectorAll('.player-inventory-slot.is-active')).toHaveLength(1);
      expect(intervalSpy).toHaveBeenCalledTimes(1);
    } finally {
      act(() => root.unmount());
      expect(clearIntervalSpy).toHaveBeenCalledWith(1);
      intervalSpy.mockRestore();
      clearIntervalSpy.mockRestore();
    }
  });
});
