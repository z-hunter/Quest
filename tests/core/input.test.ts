import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultQuestSettings } from '../../src/core/displaySettings';
import { Input } from '../../src/core/Input';
import {
  GAME_DESIGN_HEIGHT,
  GAME_DESIGN_WIDTH,
  setGameDesignResolution,
} from '../../src/core/Resolution';

afterEach(() => setGameDesignResolution(GAME_DESIGN_WIDTH, GAME_DESIGN_HEIGHT));

function mapMouse(game: any, x: number, y: number) {
  const input = Object.create(Input.prototype) as Input;
  input.game = game;
  input.canvas = game.canvas;
  input.mouse = { x: 0, y: 0, clicked: false };
  (input as any).updateMouse({
    clientX: x,
    clientY: y,
  } as MouseEvent);
  return input.mouse;
}

describe('CRT mouse coordinates', () => {
  it('maps game input through the CRT curve and breathing raster but leaves editor coordinates linear', () => {
    setGameDesignResolution(100, 100);
    const settings = createDefaultQuestSettings();
    settings.screenProfile.crt.curvature = 0.13;
    settings.screenProfile.crt.breathing = 0.5;
    settings.screenProfile.crt.bezelThickness = 0;
    const canvas = {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    } as HTMLCanvasElement;
    const game = {
      canvas,
      rendererCanvas: { width: 100, height: 100 },
      settings,
      virtualScreen: { rasterScale: 0.9 },
      editor: { enabled: false },
      spriteEditor: { active: false },
    };

    const gamePoint = mapMouse(game, 90, 50);
    expect(gamePoint.x).toBeCloseTo(86.468);
    expect(gamePoint.y).toBe(50);

    game.editor.enabled = true;
    const editorPoint = mapMouse(game, 90, 50);
    expect(editorPoint.x).toBe(90);
    expect(editorPoint.y).toBe(50);
  });
});
