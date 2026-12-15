import { useCallback, useEffect, useState } from 'react';
import settingsStylesUrl from 'scanline-virtual-screen/react/styles.css?url&no-inline';
import { GameCanvas } from './components/GameCanvas';
import { UIOverlay } from './components/UIOverlay';
import { PlayerInventoryPanel } from './components/inventory/PlayerInventoryPanel';
import { useEditorStore } from './store/editorStore';
import { Game, SPRITE_EDITOR_HASH } from './core/Game';
import './index.css';
import './editor.css';

let settingsStylesLoad: Promise<void> | undefined;

function loadSettingsStyles(): Promise<void> {
  // Vite remembers failed CSS preloads. Own this link so a retry can request it again.
  return (settingsStylesLoad ??= new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = settingsStylesUrl;
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener(
      'error',
      () => {
        link.remove();
        reject(new Error(`Could not load editor settings styles from ${settingsStylesUrl}`));
      },
      { once: true }
    );
    document.head.append(link);
  }).catch((error) => {
    settingsStylesLoad = undefined;
    throw error;
  }));
}

async function loadScenePanels() {
  const [{ HierarchyPanel }, { PropertiesPanel }, { EditorBottomMenu }] = await Promise.all([
    import('./components/editor/HierarchyPanel'),
    import('./components/editor/PropertiesPanel'),
    import('./components/editor/EditorBottomMenu'),
    loadSettingsStyles(),
  ]);
  return { HierarchyPanel, PropertiesPanel, EditorBottomMenu };
}

async function loadSpritePanels() {
  const [{ SpritePropertiesPanel }, { SpriteBottomMenu }] = await Promise.all([
    import('./components/tools/SpritePropertiesPanel'),
    import('./components/tools/SpriteBottomMenu'),
  ]);
  return { SpritePropertiesPanel, SpriteBottomMenu };
}

function App() {
  const [game, setGame] = useState<Game | null>(null);
  const [scenePanels, setScenePanels] = useState<Awaited<
    ReturnType<typeof loadScenePanels>
  > | null>(null);
  const [spritePanels, setSpritePanels] = useState<Awaited<
    ReturnType<typeof loadSpritePanels>
  > | null>(null);
  const editorEnabled = useEditorStore((state) => state.enabled);
  const spriteEditorEnabled = useEditorStore((state) => state.spriteEditorEnabled);

  const handleGameInit = useCallback((game: Game) => {
    game.loadEditorPanels = (mode) =>
      mode === 'scene-editor'
        ? loadScenePanels().then(setScenePanels)
        : loadSpritePanels().then(setSpritePanels);
    setGame(game);
  }, []);

  useEffect(() => {
    if (!game) return;
    const handleHashChange = () => {
      if (window.location.hash === SPRITE_EDITOR_HASH) {
        game.requestEditorMode('sprite-editor');
      } else {
        game.closeSpriteEditor();
      }
    };
    if (window.location.hash === SPRITE_EDITOR_HASH) handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [game]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (Game.instance?.hasUnsavedEditorChanges()) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const showLayout = (editorEnabled || spriteEditorEnabled) && game !== null;
  const sceneLayout = showLayout && editorEnabled && !spriteEditorEnabled ? scenePanels : null;
  const spriteLayout = showLayout && spriteEditorEnabled ? spritePanels : null;

  return (
    <div className="app-container">
      <div className="workspace-row">
        {sceneLayout && <sceneLayout.HierarchyPanel />}

        {/* Center Column: Game + Bottom Menu */}
        <div className="editor-center-column">
          {/* Center Game Area */}
          <div className="game-wrapper">
            <div id="game-container">
              <GameCanvas onGameInit={handleGameInit} />
              {/* UIOverlay sits ABSOLUTELY on top of the GameCanvas inside this wrapper */}
              <UIOverlay game={game} />
              {!showLayout && game ? <PlayerInventoryPanel game={game} /> : null}
            </div>
          </div>

          {spriteLayout && <spriteLayout.SpriteBottomMenu />}
          {sceneLayout && <sceneLayout.EditorBottomMenu />}
        </div>

        {spriteLayout && <spriteLayout.SpritePropertiesPanel />}
        {sceneLayout && <sceneLayout.PropertiesPanel />}
      </div>
    </div>
  );
}

export default App;
