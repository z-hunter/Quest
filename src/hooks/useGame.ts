import { Game } from '../core/Game';

/**
 * Hook to access the Game instance.
 * Currently a direct wrapper around the singleton, acting as a facade.
 * In the future, this can be upgraded to use Context or a State Manager (Zustand/Jotai)
 * to provide reactivity without changing the consuming components.
 */
export const useGame = (): Game => {
  if (!Game.instance) {
    throw new Error('Game instance not initialized!');
  }
  return Game.instance;
};

export type SceneEditorGame = Game & { editor: NonNullable<Game['editor']> };
type SpriteEditorGame = Game & { spriteEditor: NonNullable<Game['spriteEditor']> };

export const useSceneEditorGame = (): SceneEditorGame => {
  const game = useGame();
  if (!game.editor) throw new Error('Scene Editor not initialized!');
  return game as SceneEditorGame;
};

export const useSpriteEditorGame = (): SpriteEditorGame => {
  const game = useGame();
  if (!game.spriteEditor) throw new Error('Sprite Editor not initialized!');
  return game as SpriteEditorGame;
};
