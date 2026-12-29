import { describe, expect, it } from 'vitest';
import { Game } from '../../src/core/Game';
import { createDefaultQuestSettings } from '../../src/core/displaySettings';

function createGame(overrides: Record<string, unknown> = {}): Game {
  return Object.assign(Object.create(Game.prototype), {
    settings: createDefaultQuestSettings(),
    editor: { enabled: false },
    spriteEditor: { active: false },
    requestedEditorMode: 'game',
    console: { isClosedModal: false },
    sceneManager: { hasDeferredSceneScripts: false, currentScene: {} },
    consoleInput: { disabled: false },
    ...overrides,
  }) as Game;
}

describe('Game command autocompletion availability', () => {
  it('is enabled during active gameplay without requiring input focus', () => {
    expect(createGame().commandAutocompletionEnabled).toBe(true);
  });

  it.each([
    [
      'preference OFF',
      { settings: { ...createDefaultQuestSettings(), commandAutocompletion: false } },
    ],
    ['scene editor active', { editor: { enabled: true } }],
    ['editor transition requested', { requestedEditorMode: 'scene-editor' }],
    ['sprite editor active', { spriteEditor: { active: true } }],
    ['closed console modal', { console: { isClosedModal: true } }],
    [
      'deferred scene startup',
      { sceneManager: { hasDeferredSceneScripts: true, currentScene: {} } },
    ],
    ['no current scene', { sceneManager: { hasDeferredSceneScripts: false, currentScene: null } }],
    ['missing command input', { consoleInput: null }],
    ['disabled command input', { consoleInput: { disabled: true } }],
  ])('is disabled when %s', (_reason, overrides) => {
    expect(createGame(overrides).commandAutocompletionEnabled).toBe(false);
  });
});
