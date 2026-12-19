export const GAME_DESIGN_WIDTH = 420;
export const GAME_DESIGN_HEIGHT = 300;

let activeResolution = { width: GAME_DESIGN_WIDTH, height: GAME_DESIGN_HEIGHT };
const resolutionListeners = new Set<() => void>();

export type GameDesignResolution = {
  width: number;
  height: number;
};

export function getGameDesignResolution(): GameDesignResolution {
  return { ...activeResolution };
}

export function getGameDesignWidth(): number {
  return activeResolution.width;
}

export function getGameDesignHeight(): number {
  return activeResolution.height;
}

export function subscribeGameDesignResolution(listener: () => void): () => void {
  resolutionListeners.add(listener);
  return () => {
    resolutionListeners.delete(listener);
  };
}

export function setGameDesignResolution(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
  const next = { width: Math.round(width), height: Math.round(height) };
  if (next.width === activeResolution.width && next.height === activeResolution.height) return;
  activeResolution = next;
  resolutionListeners.forEach((listener) => listener());
}
