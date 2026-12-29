import { getGameDesignResolution } from './Resolution';
import type { Game } from './Game';

// Invert the CRT's screen-to-source mapping at the prompt, including the bezel.
export function getPromptScreenY(game: Game, sourceX: number, sourceY: number): number {
  const crt = game.settings.screenProfile.crt;
  if (!crt.crtEmulation) return sourceY;
  const raster = crt.breathing > 0 ? (game.virtualScreen?.rasterScale ?? 1) : 1;
  const x = (2 * sourceX - 1) / raster;
  const y = (2 * sourceY - 1) / raster;
  const curve = crt.curvature;
  const zoom = 1 + curve * 0.1;
  // The shader warps X first, then uses that warped X to calculate Y.
  const warpedY = y / (1 + (x * x * curve) / 3.2);
  const inset = crt.bezelThickness / (game.rendererCanvas?.height || 1);
  return inset + (0.5 + warpedY / (2 * zoom)) * (1 - 2 * inset);
}

export class Input {
  game: any; // Using any to avoid circular dependency for now
  canvas: HTMLCanvasElement;
  mouse: { x: number; y: number; clicked: boolean };
  keys: { [key: string]: boolean };
  private listenersAttached: boolean;

  private readonly onMouseMove: (e: MouseEvent) => void;
  private readonly onMouseDown: (e: MouseEvent) => void;
  private readonly onContextMenu: (e: Event) => void;
  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onKeyUp: (e: KeyboardEvent) => void;

  constructor(game: any) {
    this.game = game;
    this.canvas = game.canvas;
    this.mouse = { x: 0, y: 0, clicked: false };
    this.keys = {};
    this.listenersAttached = false;

    this.onMouseMove = (e: MouseEvent) => {
      this.updateMouse(e);
    };

    this.onMouseDown = (e: MouseEvent) => {
      e.preventDefault(); // Prevent canvas from stealing focus
      this.updateMouse(e);
      this.mouse.clicked = true;
      if (this.game.onMouseClick) {
        this.game.onMouseClick(this.mouse.x, this.mouse.y, e.button === 0 && e.ctrlKey);
      }
    };

    this.onContextMenu = (e: Event) => {
      e.preventDefault();
    };

    this.onKeyDown = (e: KeyboardEvent) => {
      // Toggle console by physical backquote key, independent of keyboard layout.
      if (e.code === 'Backquote') {
        e.preventDefault();
        if (this.game.console) {
          this.game.console.toggle();
        }
        return;
      }

      if (this.game.console?.continueClosedModal()) {
        e.preventDefault();
        return;
      }

      this.keys[e.key] = true;
    };

    this.onKeyUp = (e: KeyboardEvent) => {
      this.keys[e.key] = false;
    };

    this.setupListeners();
  }

  private updateMouse(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const { width, height } = getGameDesignResolution();
    let u = (e.clientX - rect.left) / rect.width;
    let v = (e.clientY - rect.top) / rect.height;
    const crt = this.game.settings?.screenProfile?.crt;

    if (crt?.crtEmulation && !this.game.editor?.enabled && !this.game.spriteEditor?.active) {
      const output = this.game.rendererCanvas;
      if ((crt.bezelThickness ?? 0) > 0) {
        const insetX = crt.bezelThickness / (output?.width || rect.width);
        const insetY = crt.bezelThickness / (output?.height || rect.height);
        u = (u - insetX) / Math.max(0.0001, 1 - 2 * insetX);
        v = (v - insetY) / Math.max(0.0001, 1 - 2 * insetY);
      }
      if (crt.curvature > 0) {
        let x = (u - 0.5) * 2 * (1 + crt.curvature * 0.1);
        let y = (v - 0.5) * 2 * (1 + crt.curvature * 0.1);
        x *= 1 + (Math.abs(y) / 5) ** 2 * crt.curvature * 5;
        y *= 1 + (Math.abs(x) / 4) ** 2 * crt.curvature * 5;
        u = x / 2 + 0.5;
        v = y / 2 + 0.5;
      }
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && (crt.breathing ?? 0) > 0) {
        const rasterScale = this.game.virtualScreen?.rasterScale ?? 1;
        u = (u - 0.5) * rasterScale + 0.5;
        v = (v - 0.5) * rasterScale + 0.5;
      }
    }

    this.mouse.x = u * width;
    this.mouse.y = v * height;
  }

  setupListeners(): void {
    if (this.listenersAttached) {
      return;
    }

    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);

    // Keyboard listeners stay on window to catch global input.
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.listenersAttached = true;
  }

  private detachCanvasListeners(canvas: HTMLCanvasElement): void {
    canvas.removeEventListener('mousemove', this.onMouseMove);
    canvas.removeEventListener('mousedown', this.onMouseDown);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
  }

  isDown(key: string): boolean {
    return !!this.keys[key];
  }

  updateCanvas(newCanvas: HTMLCanvasElement): void {
    if (this.canvas === newCanvas) {
      return;
    }

    if (this.listenersAttached) {
      this.detachCanvasListeners(this.canvas);
    }

    this.canvas = newCanvas;
    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  destroy(): void {
    if (!this.listenersAttached) {
      return;
    }

    this.detachCanvasListeners(this.canvas);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.listenersAttached = false;
  }
}
