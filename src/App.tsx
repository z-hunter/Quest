import { lazy, Suspense, useState, useEffect } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { UIOverlay } from './components/UIOverlay';
import { PlayerInventoryPanel } from './components/inventory/PlayerInventoryPanel';
import { useEditorStore } from './store/editorStore';
import { Game } from './core/Game';
import './index.css';
import './editor.css';

const HierarchyPanel = lazy(() =>
  import('./components/editor/HierarchyPanel').then(({ HierarchyPanel }) => ({
    default: HierarchyPanel,
  }))
);
const PropertiesPanel = lazy(() =>
  import('./components/editor/PropertiesPanel').then(({ PropertiesPanel }) => ({
    default: PropertiesPanel,
  }))
);
const EditorBottomMenu = lazy(() =>
  import('./components/editor/EditorBottomMenu').then(({ EditorBottomMenu }) => ({
    default: EditorBottomMenu,
  }))
);
const SpritePropertiesPanel = lazy(() =>
  import('./components/tools/SpritePropertiesPanel').then(({ SpritePropertiesPanel }) => ({
    default: SpritePropertiesPanel,
  }))
);
const SpriteBottomMenu = lazy(() =>
  import('./components/tools/SpriteBottomMenu').then(({ SpriteBottomMenu }) => ({
    default: SpriteBottomMenu,
  }))
);

function App() {
  const [game, setGame] = useState<Game | null>(null);
  const editorEnabled = useEditorStore((state) => state.enabled);
  const spriteEditorEnabled = useEditorStore((state) => state.spriteEditorEnabled);
  const toggleSpriteEditor = useEditorStore((state) => state.toggleSpriteEditor);

  useEffect(() => {
    const handleHashChange = () => {
      const active = window.location.hash === '#sprite-editor';
      if (game) game.spriteEditor.toggle(active);
      else toggleSpriteEditor(active);
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [game, toggleSpriteEditor]);

  useEffect(() => {
    if (!spriteEditorEnabled && window.location.hash === '#sprite-editor') {
      window.location.hash = '';
    }
  }, [spriteEditorEnabled]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const isSceneDirty = Game.instance?.editor?.persistenceManager?.isCurrentSceneDirty?.();
      const isSpriteDirty = Game.instance?.spriteEditor?.isDirty;

      if (isSceneDirty || isSpriteDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const showLayout = (editorEnabled || spriteEditorEnabled) && game !== null;

  return (
    <div className="app-container">
      <div className="workspace-row">
        {/* Left Panel - Hierarchy or Empty/SpriteList */}
        {showLayout && editorEnabled && !spriteEditorEnabled && (
          <Suspense fallback={<div className="editor-sidebar left" aria-hidden="true" />}>
            <HierarchyPanel />
          </Suspense>
        )}
        {/* TODO: Sprite List? */}

        {/* Center Column: Game + Bottom Menu */}
        <div className="editor-center-column">
          {/* Center Game Area */}
          <div className="game-wrapper">
            <div id="game-container">
              <GameCanvas onGameInit={setGame} />
              {/* UIOverlay sits ABSOLUTELY on top of the GameCanvas inside this wrapper */}
              <UIOverlay game={game} />
              {!showLayout && game ? <PlayerInventoryPanel game={game} /> : null}
            </div>
          </div>

          {/* Bottom Bar - moved INSIDE the center column */}
          {showLayout && (
            <Suspense fallback={<div className="editor-bottom-menu" aria-hidden="true" />}>
              {spriteEditorEnabled ? (
                <SpriteBottomMenu />
              ) : editorEnabled ? (
                <EditorBottomMenu />
              ) : null}
            </Suspense>
          )}
        </div>

        {/* Right Panel - Properties */}
        {showLayout && (
          <Suspense fallback={<div className="editor-sidebar right" aria-hidden="true" />}>
            {spriteEditorEnabled ? (
              <SpritePropertiesPanel />
            ) : editorEnabled ? (
              <PropertiesPanel />
            ) : null}
          </Suspense>
        )}
      </div>
    </div>
  );
}

export default App;
