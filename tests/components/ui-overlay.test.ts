import React, { act } from 'react';
import { Window } from 'happy-dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { Game } from '../../src/core/Game';
import { useEditorStore } from '../../src/store/editorStore';
import type { SceneEditor } from '../../src/tools/SceneEditor';
import { EditorUI } from '../../src/tools/editor/EditorUI';
import { createSceneFixture } from '../fixtures/sceneFactory';
import { ComponentSystem } from '../../src/systems/ComponentSystem';
import { createDefaultQuestSettings } from '../../src/core/displaySettings';
import { CommandKnowledge } from '../../src/mechanics/CommandKnowledge';
import { COMMAND_KNOWLEDGE_INVENTORY_SCOPE } from '../../src/mechanics/CommandKnowledge';

vi.mock('../../src/components/ConsoleOverlay', () => ({ ConsoleOverlay: () => null }));
vi.mock('../../src/components/inventory/InventoryEntityCanvas', () => ({
  InventoryEntityCanvas: () => null,
}));

async function renderOverlay(fixture?: ReturnType<typeof createSceneFixture>) {
  const domWindow = new Window();
  vi.stubGlobal('window', domWindow);
  vi.stubGlobal('document', domWindow.document);
  vi.stubGlobal('Element', domWindow.Element);
  vi.stubGlobal('HTMLElement', domWindow.HTMLElement);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const { createRoot } = await import('react-dom/client');
  const { UIOverlay } = await import('../../src/components/UIOverlay');
  const { PlayerInventoryPanel } =
    await import('../../src/components/inventory/PlayerInventoryPanel');
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const initialEditorState = useEditorStore.getState();
  let notifyConsole = () => {};
  const gameConsole = {
    isOpen: false,
    isClosedModal: false,
    history: [] as string[],
    continueClosedModal: () => false,
    toggle: vi.fn(),
    subscribe(listener: () => void) {
      notifyConsole = listener;
      return () => {};
    },
  };
  const game: Game = Object.assign(Object.create(Game.prototype), {
    editorModeRequest: 0,
    requestedEditorMode: 'game',
    console: gameConsole,
    sceneManager: { currentScene: fixture?.scene || null, activateCurrentSceneScripts: vi.fn() },
    settings: createDefaultQuestSettings(),
    commandKnowledge: new CommandKnowledge(),
    focusCommandInput: Game.prototype.focusCommandInput,
    revealCommandCursor: vi.fn(),
    submitGameplayInput: vi.fn(),
    ...(fixture
      ? { inventoryManager: fixture.game.inventoryManager, textAssets: fixture.game.textAssets }
      : { getInventoryPreviewEntity: () => null, subscribeInventoryUi: () => () => {} }),
  });
  onTestFinished(async () => {
    act(() => root.unmount());
    useEditorStore.setState(initialEditorState);
    await domWindow.happyDOM.close();
    vi.unstubAllGlobals();
  });
  const commits = vi.fn();
  let checkInventory = () => {};
  if (fixture) {
    vi.spyOn(domWindow, 'setInterval').mockImplementation((callback, ms) => {
      expect(ms).toBe(500);
      checkInventory = callback as () => void;
      return 1;
    });
  }
  const profile = (id: string, children: React.ReactElement) =>
    React.createElement(React.Profiler, { id, onRender: commits, children });
  act(() =>
    root.render(
      React.createElement(
        React.Fragment,
        null,
        profile('overlay', React.createElement(UIOverlay, { game })),
        fixture && profile('panel', React.createElement(PlayerInventoryPanel, { game }))
      )
    )
  );
  commits.mockClear();
  return { game, container, gameConsole, notifyConsole, commits, checkInventory };
}

describe('UIOverlay', () => {
  const keydown = (input: HTMLInputElement, key: string, shiftKey = false, ctrlKey = false) => {
    const event = new window.KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      shiftKey,
      ctrlKey,
    });
    input.dispatchEvent(event);
    return event;
  };

  it('cycles command completions forward and backward, then Escape restores the original edit', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const lexicon = fixture.textAssets.getParserLexicon();
    const plan = (intent: string) =>
      ({
        stage: 'regex-v1',
        output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
        debug: { rawInput: intent, normalizedInput: intent, verb: intent, noun: '', intent },
      }) as any;
    game.commandKnowledge.registerAcceptedIntent('LOOK', plan('look'), lexicon);
    const state = game.commandKnowledge.toJSON();
    state.expressions.lock = { original: 'LOCK', count: 1, lastUsed: 2 };
    state.expressions.load = { original: 'LOAD', count: 1, lastUsed: 3 };
    game.commandKnowledge.fromJSON(state);
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    input.focus();

    const firstEvent = keydown(input, 'Tab');
    const first = input.value;
    act(() => keydown(input, 'Tab'));
    const next = input.value;
    act(() => keydown(input, 'Tab'));
    const third = input.value;
    expect(new Set([first, next, third]).size).toBe(3);
    expect(first).not.toBe('LO');
    expect(next).not.toBe(first);
    act(() => keydown(input, 'Tab', true));
    expect(input.value).toBe(third);
    act(() => keydown(input, 'Escape'));
    expect(input.value).toBe('LO');
    expect(input.selectionStart).toBe(2);
    expect(firstEvent.defaultPrevented).toBe(true);
  });

  it('invalidates completion on submission and preserves ordinary history navigation', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LOOK';
    input.setSelectionRange(4, 4);
    input.focus();
    act(() => keydown(input, 'Tab'));
    act(() => keydown(input, 'Enter'));
    expect(game.submitGameplayInput).toHaveBeenCalledWith(expect.any(String));
    expect(input.value).toBe('');

    game.console.history = ['LOOK AT door'];
    act(() => keydown(input, 'ArrowUp', false, true));
    expect(input.value).toBe('LOOK AT door');
    expect(document.activeElement).toBe(input);
  });

  it('does not cycle while Command Autocompletion is disabled and restarts after edits', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const door = fixture.addEntity('door', { title: 'The door' });
    game.commandKnowledge.registerDisclosedObject(fixture.scene.id, door.name, 'The door');
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK',
      {
        stage: 'regex-v1',
        output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
        debug: {
          rawInput: 'LOOK',
          normalizedInput: 'LOOK',
          verb: 'LOOK',
          noun: '',
          intent: 'look',
        },
      } as any,
      fixture.textAssets.getParserLexicon()
    );
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    game.settings.commandAutocompletion = false;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    input.blur();
    const disabledEvent = keydown(input, 'Tab');
    expect(input.value).toBe('LO');
    expect(disabledEvent.defaultPrevented).toBe(false);

    game.settings.commandAutocompletion = true;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    input.focus();
    act(() => keydown(input, 'Tab'));
    input.value = 'OPEN';
    input.setSelectionRange(4, 4);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    act(() => keydown(input, 'Tab'));
    expect(input.value).not.toContain('LO');
    expect(document.activeElement).toBe(input);
  });

  it('does not prevent Tab without focus or when no candidates are available', async () => {
    const fixture = createSceneFixture();
    const { container } = await renderOverlay(fixture);
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    const unfocused = keydown(input, 'Tab');
    expect(unfocused.defaultPrevented).toBe(false);
    input.focus();
    input.value = 'ZZZZ';
    const noCandidate = keydown(input, 'Tab');
    expect(noCandidate.defaultPrevented).toBe(false);
  });

  it('completes a disclosed scene name after LOOK without a typed preposition', async () => {
    const fixture = createSceneFixture();
    const linda = fixture.addEntity('npc', { title: 'Linda' });
    const { game, container } = await renderOverlay(fixture);
    game.registerDisclosedResponse('You see Linda.', {
      sceneId: fixture.scene.id,
      objectId: linda.name,
      title: 'Linda',
    });
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.focus();
    input.value = 'LOOK LI';
    input.setSelectionRange(7, 7);
    act(() => input.dispatchEvent(new window.Event('input', { bubbles: true })));
    act(() => keydown(input, 'Tab'));
    expect(input.value).toBe('LOOK Linda');
  });

  it('moves the top suggestion below the prompt on Shift+Tab and restores it on Tab', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const state = game.commandKnowledge.toJSON();
    for (const [index, word] of ['LOOK', 'LOCK', 'LOAD', 'LOST'].entries()) {
      state.expressions[word.toLowerCase()] = { original: word, count: 4 - index, lastUsed: 1 };
    }
    game.commandKnowledge.fromJSON(state);
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.style.setProperty('--game-viewport-left', '500px');
    input.style.setProperty('--game-viewport-width', '840px');
    input.style.setProperty('--game-viewport-height', `${window.innerHeight}px`);
    game.settings.screenProfile.crt.crtEmulation = true;
    game.settings.screenProfile.crt.curvature = 0;
    input.value = 'LO';
    input.focus();
    input.setSelectionRange(2, 2);
    act(() => input.dispatchEvent(new window.Event('input', { bubbles: true })));
    const rows = () => {
      const buttons = Array.from(container.querySelectorAll('.command-completion-candidate'));
      const footer = buttons.at(-1)?.hasAttribute('data-completion-footer');
      expect(buttons.filter((row) => row.getAttribute('aria-current') === 'true')).toEqual([
        buttons.at(footer ? -2 : -1),
      ]);
      return buttons.map((row) => row.textContent);
    };
    expect(rows()).toEqual(['LOST', 'LOAD', 'LOCK', 'LOOK']);
    const panel = container.querySelector<HTMLElement>('.command-completion-panel')!;
    const normalBottom = panel.style.translate;
    const animate = vi.fn(() => ({ cancel: vi.fn(), onfinish: null }));
    const prototype = Object.getPrototypeOf(panel.querySelector('button')!);
    const originalAnimate = prototype.animate;
    prototype.animate = animate;
    onTestFinished(() => {
      prototype.animate = originalAnimate;
    });
    act(() => keydown(input, 'Tab', true));
    const outgoing = panel.querySelector<HTMLElement>('.command-completion-outgoing')!;
    expect(outgoing.parentElement?.style.overflow).toBe('hidden');
    expect(outgoing.parentElement?.style.right).toBe('-8px');
    expect(animate).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ transform: 'translateX(100%)' })]),
      expect.anything()
    );
    expect(input.value).toBe('LOST');
    expect(rows()).toEqual(['LOAD', 'LOCK', 'LOOK', 'LOST']);
    expect(panel.style.translate).toBe('0 1lh');
    expect(game.commandPromptInset).toBe(0);
    act(() => keydown(input, 'Tab', true));
    expect(input.value).toBe('LOAD');
    expect(rows()).toEqual(['LOCK', 'LOOK', 'LOST', 'LOAD']);
    act(() => keydown(input, 'Tab'));
    expect(input.value).toBe('LOST');
    expect(rows()).toEqual(['LOAD', 'LOCK', 'LOOK', 'LOST']);
    act(() => keydown(input, 'Tab', true));
    expect(input.value).toBe('LOAD');
    act(() => keydown(input, 'Escape'));
    game.settings.screenProfile.crt.crtEmulation = false;
    act(() => keydown(input, 'Tab', true));
    expect(game.commandPromptInset).toBe(10);
    act(() => keydown(input, 'Tab'));
    expect(game.commandPromptInset).toBe(0);
    expect(input.value).toBe('LOOK');
    expect(rows()).toEqual(['LOST', 'LOAD', 'LOCK', 'LOOK']);
    expect(panel.style.translate).toBe(normalBottom);
    act(() => keydown(input, 'Tab'));
    expect(input.value).toBe('LOOK');
    expect(rows()).toEqual(['LOOK', 'LOST', 'LOAD', 'LOCK']);
    expect(new Set(rows()).size).toBe(4);
    act(() => keydown(input, 'Escape'));
    expect(rows()).toEqual(['LOST', 'LOAD', 'LOCK', 'LOOK']);
  });

  it('starts Shift+Tab at the last suggestion and cycles Tab to the first', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const lexicon = fixture.textAssets.getParserLexicon();
    const intent = {
      stage: 'regex-v1',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
      debug: { rawInput: 'LOOK', normalizedInput: 'LOOK', verb: 'LOOK', noun: '', intent: 'look' },
    } as any;
    game.commandKnowledge.registerAcceptedIntent('LOOK', intent, lexicon);
    const state = game.commandKnowledge.toJSON();
    state.expressions.lock = { original: 'LOCK', count: 1, lastUsed: 2 };
    state.expressions.load = { original: 'LOAD', count: 1, lastUsed: 3 };
    game.commandKnowledge.fromJSON(state);
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    input.focus();
    const options = game
      .getCommandCompletions()!
      .candidates.map((candidate: any) => candidate.text);

    act(() => keydown(input, 'Tab', true));
    expect(input.value).toBe(options.at(-1));
    expect(game.getCommandCompletionSelection()).toBe(options.length - 1);
    act(() => keydown(input, 'Tab'));
    expect(input.value).toBe(options[0]);
    expect(game.getCommandCompletionSelection()).toBe(0);
    act(() => keydown(input, 'Tab'));
    expect(input.value).toBe(options[0]);
    expect(game.getCommandCompletionSelection()).toBe(0);
  });

  it('submits the raw command when Enter is pressed before choosing a candidate', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const intent = {
      stage: 'regex-v1',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
      debug: { rawInput: 'LOOK', normalizedInput: 'LOOK', verb: 'LOOK', noun: '', intent: 'look' },
    } as any;
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK',
      intent,
      fixture.textAssets.getParserLexicon()
    );
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    input.focus();
    expect(game.getCommandCompletions()?.candidates.length).toBeGreaterThan(0);

    act(() => keydown(input, 'Enter'));

    expect(game.submitGameplayInput).toHaveBeenCalledWith('LO');
    expect(input.value).toBe('');
  });

  it('keeps the completion after manual caret movement and invalidates it on scene change', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const intent = {
      stage: 'regex-v1',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
      debug: { rawInput: 'LOOK', normalizedInput: 'LOOK', verb: 'LOOK', noun: '', intent: 'look' },
    } as any;
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK',
      intent,
      fixture.textAssets.getParserLexicon()
    );
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    input.focus();
    act(() => keydown(input, 'Tab'));
    const sceneCompleted = input.value;
    input.setSelectionRange(1, 1);
    const escape = keydown(input, 'Escape');
    expect(escape.defaultPrevented).toBe(false);
    expect(input.value).toBe(sceneCompleted);

    input.value = 'LO';
    input.setSelectionRange(2, 2);
    act(() => keydown(input, 'Tab'));
    const completed = input.value;
    game.sceneManager.currentScene = fixture.addScene('new-scene');
    const stale = keydown(input, 'Escape');
    expect(stale.defaultPrevented).toBe(false);
    expect(input.value).toBe(completed);
  });

  it('applies a clicked candidate and returns focus to the command input', async () => {
    const fixture = createSceneFixture();
    const { game, container } = await renderOverlay(fixture);
    const intent = {
      stage: 'regex-v1',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
      debug: { rawInput: 'LOOK', normalizedInput: 'LOOK', verb: 'LOOK', noun: '', intent: 'look' },
    } as any;
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK',
      intent,
      fixture.textAssets.getParserLexicon()
    );
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LO';
    input.setSelectionRange(2, 2);
    const candidate = game.getCommandCompletions()!.candidates[0];
    const focus = vi.spyOn(game, 'focusCommandInput');
    expect(game.applyCommandCompletionCandidate(candidate)).toBe(true);
    game.focusCommandInput();
    expect(focus).toHaveBeenCalledOnce();
    expect(input.value).toBe(candidate.text);
    expect(document.activeElement).toBe(input);
  });

  it('renders the candidate panel, applies a clicked title, and returns focus', async () => {
    const fixture = createSceneFixture();
    const door = fixture.addEntity('door', { title: 'The door' });
    const { game, container } = await renderOverlay(fixture);
    container.style.setProperty('--game-viewport-left', '500px');
    container.style.setProperty('--game-viewport-width', '800px');
    game.commandKnowledge.registerDisclosedObject(fixture.scene.id, door.name, 'The door');
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK',
      {
        stage: 'regex-v1',
        output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
        debug: {
          rawInput: 'LOOK',
          normalizedInput: 'LOOK',
          verb: 'LOOK',
          noun: '',
          intent: 'look',
        },
      } as any,
      fixture.textAssets.getParserLexicon()
    );
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LOOK AT the d';
    input.style.setProperty('--game-viewport-left', '500px');
    input.style.setProperty('--game-viewport-width', '800px');
    input.setSelectionRange(input.value.length, input.value.length);
    input.focus();
    act(() => input.dispatchEvent(new window.Event('input', { bubbles: true })));
    expect(game.getKnownCommandTitles()).toContain('The door');
    expect(game.getCommandCompletions()?.candidates.map((item: any) => item.text)).toContain(
      'door'
    );
    const panel = container.querySelector('[data-testid="command-completion-panel"]');
    const candidate = panel?.querySelector<HTMLButtonElement>('.command-completion-candidate');
    expect(candidate?.textContent).toBe('door');
    act(() => candidate?.click());
    expect(input.value).toBe('LOOK AT the door');
    expect(document.activeElement).toBe(input);
  });

  it('removes stale candidate buttons after a disclosed object becomes hidden', async () => {
    const fixture = createSceneFixture();
    const door = fixture.addEntity('door', { title: 'The door' });
    const { game, container } = await renderOverlay(fixture);
    container.style.setProperty('--game-viewport-left', '500px');
    container.style.setProperty('--game-viewport-width', '800px');
    game.commandKnowledge.registerDisclosedObject(fixture.scene.id, door.name, 'The door');
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK',
      {
        stage: 'regex-v1',
        output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
        debug: {
          rawInput: 'LOOK',
          normalizedInput: 'LOOK',
          verb: 'LOOK',
          noun: '',
          intent: 'look',
        },
      } as any,
      fixture.textAssets.getParserLexicon()
    );
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LOOK AT the d';
    input.style.setProperty('--game-viewport-left', '500px');
    input.style.setProperty('--game-viewport-width', '800px');
    input.setSelectionRange(input.value.length, input.value.length);
    input.focus();
    act(() => input.dispatchEvent(new window.Event('input', { bubbles: true })));
    expect(game.getKnownCommandTitles()).toContain('The door');
    expect(container.querySelector('.command-completion-candidate')).not.toBeNull();

    door.hidden = 'lookable' as any;
    act(() => input.dispatchEvent(new window.Event('input', { bubbles: true })));
    expect(container.querySelector('[data-testid="command-completion-panel"]')).toBeNull();
    expect(container.querySelector('.command-completion-candidate')).toBeNull();
  });

  it('removes a frozen object suggestion when the title becomes hidden during the session', async () => {
    const fixture = createSceneFixture();
    const door = fixture.addEntity('door', { title: 'The door' });
    const { game, container } = await renderOverlay(fixture);
    const intent = {
      stage: 'regex-v1',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'x' }] },
      debug: { rawInput: 'LOOK', normalizedInput: 'LOOK', verb: 'LOOK', noun: '', intent: 'look' },
    } as any;
    game.commandKnowledge.registerAcceptedIntent(
      'LOOK AT door',
      intent,
      fixture.textAssets.getParserLexicon()
    );
    game.commandKnowledge.registerDisclosedObject(fixture.scene.id, door.name, 'The door');
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    input.value = 'LOOK AT the d';
    input.setSelectionRange(input.value.length, input.value.length);
    input.focus();
    const start = keydown(input, 'Tab');
    expect(start.defaultPrevented).toBe(true);
    expect(input.value).toBe('LOOK AT the door');

    door.hidden = 'lookable' as any;
    const stale = keydown(input, 'Tab');
    expect(stale.defaultPrevented).toBe(false);
    expect(input.value).toBe('LOOK AT the door');
  });

  it('clears the preview and slots together when a switch hides held items', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery', { groupID: '#cells' });
    const spare = fixture.addEntity('spare', { groupID: '#cells' });
    const sw = { type: 'Switch' as const, state: 1, groupId1: '#cells' };
    const trigger = fixture.addEntity('drawer', { components: [sw] });
    const manager = fixture.game.inventoryManager;
    manager.addInventoryEntity(player, battery);
    manager.addInventoryEntity(player, spare);
    const { game, container } = await renderOverlay(fixture);
    const apply = (state: 1 | 2) =>
      act(() => {
        ComponentSystem.applySwitchState(trigger, sw, fixture.scene, state);
      });
    act(() => game.openInventoryPreview(battery, 'Battery'));
    expect(container.querySelector('.inventory-preview-overlay')).not.toBeNull();
    const changed = vi.fn();
    const unsubscribe = game.subscribeInventoryUi(changed);
    onTestFinished(unsubscribe);

    apply(2);
    expect(container.querySelectorAll('.player-inventory-slot')).toHaveLength(0);
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(game.getInventoryPreviewText()).toBeNull();
    expect(changed).toHaveBeenCalledOnce();
    apply(2);
    expect(changed).toHaveBeenCalledOnce();
    apply(1);
    expect(container.querySelectorAll('.player-inventory-slot')).toHaveLength(2);
    expect(container.querySelector('.player-inventory-slot.is-active')).toBeNull();
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('also clears the overlay on a silent mutation after the renderer has reconciled the preview', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery');
    fixture.game.inventoryManager.addInventoryEntity(player, battery);
    const { game, container, checkInventory } = await renderOverlay(fixture);
    act(() => game.openInventoryPreview(battery));
    expect(container.querySelector('.inventory-preview-overlay')).not.toBeNull();
    battery.disabled = true;
    expect(game.getInventoryPreviewEntity()).toBeNull();
    act(checkInventory);
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(container.querySelector('.player-inventory-slot')).toBeNull();
    battery.disabled = false;
    act(checkInventory);
    expect(container.querySelector('.player-inventory-slot')).not.toBeNull();
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
  });

  it('ignores unchanged events and updates the overlay only for a different selection', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery');
    const { game, commits, container } = await renderOverlay(fixture);
    act(() => {
      game.inventoryManager.addInventoryEntity(player, battery);
    });
    expect(commits.mock.calls.map(([id]) => id)).toEqual(['panel']);
    commits.mockClear();
    act(() => game.inventoryManager.notifyInventoryUiChange());
    expect(commits).not.toHaveBeenCalled();
    act(() => game.openInventoryPreview(battery));
    expect(container.querySelector('.player-inventory-slot.is-active')).not.toBeNull();
    expect(container.querySelector('.inventory-preview-overlay')).not.toBeNull();
    commits.mockClear();
    act(() => game.inventoryManager.notifyInventoryUiChange());
    expect(commits).not.toHaveBeenCalled();
    act(() => {
      game.inventoryManager.removeEntityFromInventory(player, battery);
    });
    expect(container.querySelector('.inventory-preview-overlay')).toBeNull();
    expect(container.querySelector('.player-inventory-slot')).toBeNull();
  });

  it('keeps the correct slot target and text when an item ID is reused', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const battery = fixture.addEntity('battery');
    fixture.game.inventoryManager.addInventoryEntity(player, battery);
    const { game, container, checkInventory } = await renderOverlay(fixture);
    const replacement = createSceneFixture().addEntity('battery');
    game.inventory = [replacement];
    act(checkInventory);
    const log = vi.spyOn(game, 'log').mockImplementation(() => {});
    const slot = container.querySelector<HTMLButtonElement>('.player-inventory-slot')!;
    act(() => slot.click());
    expect(game.getInventoryPreviewEntity()).toBe(replacement);
    fixture.textAssets.setObject('battery', { title: 'Cell', description: 'Fully charged' });
    act(() => game.inventoryManager.notifyInventoryUiChange());
    expect(slot.title).toBe('Cell');
    act(() => slot.click());
    expect(log).toHaveBeenLastCalledWith('Fully charged');
  });

  it('Ctrl+Click inserts the resolved inventory title and does not open its preview', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const key = fixture.addEntity('brass_key', {
      title: 'Small Brass Key',
      description: 'A small brass key.',
    });
    fixture.game.inventoryManager.addInventoryEntity(player, key);
    const { game, container } = await renderOverlay(fixture);
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    (game as any).consoleInput = input;
    input.value = 'LOOK AT ';
    input.setSelectionRange(input.value.length, input.value.length);
    const log = vi.spyOn(game, 'log').mockImplementation(() => {});
    const slot = container.querySelector<HTMLButtonElement>('.player-inventory-slot')!;

    act(() =>
      slot.dispatchEvent(
        new window.MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
        })
      )
    );

    expect(input.value).toBe('LOOK AT Small Brass Key');
    expect(document.activeElement).toBe(input);
    expect(game.getInventoryPreviewEntity()).toBeNull();
    expect(log).not.toHaveBeenCalled();
    expect(game.commandKnowledge.getDisclosedObjects()).toContainEqual({
      sceneId: COMMAND_KNOWLEDGE_INVENTORY_SCOPE,
      objectId: key.name,
      title: 'Small Brass Key',
    });
  });

  it('Ctrl+Click falls through to the normal inventory preview when autocompletion is off', async () => {
    const fixture = createSceneFixture();
    const player = fixture.addPlayer();
    const key = fixture.addEntity('brass_key', {
      title: 'Small Brass Key',
      description: 'A small brass key.',
    });
    fixture.game.inventoryManager.addInventoryEntity(player, key);
    const { game, container } = await renderOverlay(fixture);
    game.settings.commandAutocompletion = false;
    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    (game as any).consoleInput = input;
    input.value = 'LOOK AT ';
    const log = vi.spyOn(game, 'log').mockImplementation(() => {});
    const slot = container.querySelector<HTMLButtonElement>('.player-inventory-slot')!;
    const disclosuresBeforeClick = game.commandKnowledge.getDisclosedObjects();

    act(() =>
      slot.dispatchEvent(
        new window.MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
        })
      )
    );

    expect(input.value).toBe('LOOK AT ');
    expect(game.getInventoryPreviewEntity()).toBe(key);
    expect(log).toHaveBeenCalledWith('A small brass key.');
    expect(game.commandKnowledge.getDisclosedObjects()).toEqual(disclosuresBeforeClick);
  });

  it('cancels a failed file browser request, keeps the UI mounted and allows retry', async () => {
    vi.doMock('../../src/components/FileBrowser', () => {
      throw new Error('File browser chunk unavailable');
    });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => {
      vi.doUnmock('../../src/components/FileBrowser');
      logError.mockRestore();
    });
    const { game, container } = await renderOverlay();
    const input = container.querySelector('#parser-input');
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const cancelSecondRequest = vi.fn();

    await act(async () => {
      game.openFileBrowser('save', 'public/scenes', onConfirm, '.json', 'Save As', onCancel);
      game.openFileBrowser(
        'load',
        'public/scenes',
        onConfirm,
        '.json',
        'Load',
        cancelSecondRequest
      );
      expect(cancelSecondRequest).toHaveBeenCalledOnce();
      expect(onCancel).not.toHaveBeenCalled();
    });
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith('Could not load file browser:', expect.any(Error));
    expect(container.querySelector('#parser-input')).toBe(input);
    expect(container.querySelector('.file-browser-modal')).toBeNull();
    expect(container.querySelector('.notification-toast')?.textContent).toContain('Could not open');

    vi.doMock('../../src/components/FileBrowser', () => ({
      FileBrowser: ({ onConfirm, title }: { onConfirm: (file: string) => void; title: string }) =>
        React.createElement('button', { onClick: () => onConfirm('room.json') }, title),
    }));
    await act(async () => {
      game.openFileBrowser('load', 'public/scenes', onConfirm, '.json', 'Load Scene', onCancel);
    });
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    const button = container.querySelector('button')!;
    expect(button.textContent).toBe('Load Scene');
    act(() => button.click());
    expect(onConfirm).toHaveBeenCalledWith('room.json');
    expect(onCancel).toHaveBeenCalledOnce();
    expect(container.querySelector('button')).toBeNull();
  });

  it('keeps command input focused when opening the editor with the console open', async () => {
    const { game, container, gameConsole, notifyConsole } = await renderOverlay();
    const editor = {
      game,
      enabled: false,
      selectObject: vi.fn(),
      toggle: () => editorUI.toggle(),
    };
    const editorUI = new EditorUI(editor as unknown as SceneEditor);
    Object.assign(game, { editor });

    const input = container.querySelector<HTMLInputElement>('#parser-input')!;
    act(() => {
      gameConsole.isOpen = true;
      notifyConsole();
    });
    expect(document.activeElement).toBe(input);

    act(() => {
      game.setEditorMode('scene-editor');
    });
    expect(document.documentElement.dataset.questMode).toBe('scene-editor');
    expect(input.disabled).toBe(false);
    expect(document.activeElement).toBe(input);

    act(() => {
      gameConsole.isOpen = false;
      notifyConsole();
    });
    expect(input.disabled).toBe(true);

    act(() => {
      game.setEditorMode('game');
    });
    expect(input.disabled).toBe(false);
  });
});
