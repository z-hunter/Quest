import React, { act } from 'react';
import { Window } from 'happy-dom';
import { expect, it, onTestFinished, vi } from 'vitest';
import { createDefaultQuestSettings } from '../../src/core/displaySettings';
import { getGameDesignResolution, setGameDesignResolution } from '../../src/core/Resolution';
import { useEditorStore } from '../../src/store/editorStore';

vi.mock('../../src/core/Game', () => ({
  SPRITE_EDITOR_HASH: '#sprite-editor',
  Game: class {
    settings = createDefaultQuestSettings();
    constructor(private canvas: HTMLCanvasElement) {}
    start() {}
    destroy() {}
    resize(width: number, height: number) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  },
}));

async function mountCanvas() {
  const dom = new Window();
  const resolution = getGameDesignResolution();
  const initialState = useEditorStore.getState();
  vi.stubGlobal('window', dom);
  vi.stubGlobal('document', dom.document);
  vi.stubGlobal('ResizeObserver', dom.ResizeObserver);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Keep the delayed layout checks out of the measured interval.
  vi.spyOn(dom, 'requestAnimationFrame').mockReturnValue(1);
  vi.spyOn(window, 'setTimeout').mockReturnValue(1);
  const { createRoot } = await import('react-dom/client');
  const { GameCanvas } = await import('../../src/components/GameCanvas');
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  onTestFinished(async () => {
    await act(() => root.unmount());
    useEditorStore.setState(initialState);
    setGameDesignResolution(resolution.width, resolution.height);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await dom.happyDOM.close();
  });
  await act(() => root.render(React.createElement(GameCanvas, { onGameInit: vi.fn() })));
  const shell = container.firstElementChild!;
  const readWidth = vi.fn(() => 840);
  Object.defineProperties(shell, { clientWidth: { get: readWidth }, clientHeight: { value: 600 } });
  await act(() => {
    window.dispatchEvent(new window.Event('resize'));
  });
  readWidth.mockClear();
  return { readWidth, canvases: Array.from(container.querySelectorAll('canvas')) };
}

it('does not measure the viewport for editor object changes', async () => {
  const { readWidth } = await mountCanvas();
  await act(() => useEditorStore.getState().incrementObjectVersion());
  expect(readWidth).not.toHaveBeenCalled();
});

it('matches all three canvases to resolution and window changes without an editor signal', async () => {
  const { canvases, readWidth } = await mountCanvas();
  const sizes = () => canvases.map((canvas) => [canvas.width, canvas.height]);
  expect(sizes()).toEqual(Array(3).fill([840, 600]));
  await act(() => setGameDesignResolution(800, 600));
  expect(sizes()).toEqual(Array(3).fill([800, 600]));
  readWidth.mockClear();
  await act(() => setGameDesignResolution(800, 600));
  expect(readWidth).not.toHaveBeenCalled();
  readWidth.mockReturnValue(400);
  await act(() => {
    window.dispatchEvent(new window.Event('resize'));
  });
  expect(sizes()).toEqual(Array(3).fill([400, 300]));
});
