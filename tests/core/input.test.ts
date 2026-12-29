import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultQuestSettings } from '../../src/core/displaySettings';
import { getPromptScreenY, Input } from '../../src/core/Input';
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
  it.each([0, 0.13, 0.45])('maps the prompt back to the screen at curvature %s', (curvature) => {
    const settings = createDefaultQuestSettings();
    Object.assign(settings.screenProfile.crt, {
      crtEmulation: true,
      curvature,
      breathing: 0.5,
      bezelThickness: 6,
    });
    const game = {
      settings,
      canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1512, height: 1080 }) },
      rendererCanvas: { width: 3024, height: 2160 },
      virtualScreen: { rasterScale: 1.01 },
    };
    const sourceX = 5 / GAME_DESIGN_WIDTH;
    const sourceY = 1 - 7 / GAME_DESIGN_HEIGHT;
    const screenY = getPromptScreenY(game as any, sourceX, sourceY);
    const zoom = 1 + curvature * 0.1;
    const centeredY = ((screenY - 6 / 2160) / (1 - 12 / 2160) - 0.5) * 2 * zoom;
    const centeredX = (2 * sourceX - 1) / 1.01 / (1 + (centeredY ** 2 * curvature) / 5);
    const screenX = 6 / 3024 + (0.5 + centeredX / (2 * zoom)) * (1 - 12 / 3024);
    const point = mapMouse(game, screenX * 1512, screenY * 1080);
    expect(point.x).toBeCloseTo(5);
    expect(point.y).toBeCloseTo(GAME_DESIGN_HEIGHT - 7);
    settings.screenProfile.crt.crtEmulation = false;
    expect(getPromptScreenY(game as any, sourceX, sourceY)).toBe(sourceY);
  });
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
