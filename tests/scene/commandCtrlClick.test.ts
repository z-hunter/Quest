import { describe, expect, it, vi } from 'vitest';
import { Game } from '../../src/core/Game';
import { GAME_DESIGN_HEIGHT, GAME_DESIGN_WIDTH } from '../../src/core/Resolution';
import {
  CommandKnowledge,
  COMMAND_KNOWLEDGE_INVENTORY_SCOPE,
} from '../../src/mechanics/CommandKnowledge';
import { createSceneFixture } from '../fixtures/sceneFactory';

function enableCtrlClick(fixture: ReturnType<typeof createSceneFixture>, value = 'LOOK') {
  const input = {
    value,
    selectionStart: value.length,
    selectionEnd: value.length,
    setSelectionRange(start: number, end: number) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
  } as HTMLInputElement;
  const game = fixture.game as any;
  Object.assign(game, {
    settings: { commandAutocompletion: true },
    sceneManager: { ...game.sceneManager, hasDeferredSceneScripts: false },
    console: { isClosedModal: false, continueClosedModal: vi.fn(() => false) },
    consoleInput: input,
    editor: null,
    commandKnowledge: new CommandKnowledge(),
    getEditorMode: () => 'game',
    isEditorModeRequested: false,
    insertCommandTitleFromClick: Game.prototype.insertCommandTitleFromClick,
    focusCommandInput: vi.fn(),
    invalidateCommandCompletionSession: vi.fn(),
  });
  Object.defineProperty(game, 'commandAutocompletionEnabled', {
    configurable: true,
    get: Object.getOwnPropertyDescriptor(Game.prototype, 'commandAutocompletionEnabled')?.get?.bind(
      game
    ),
  });
  return { game, input };
}

describe('Ctrl+click command title insertion', () => {
  it('inserts the title from the shared interactive hit test and does not activate the target', () => {
    const fixture = createSceneFixture('hall');
    const target = fixture.addTriggerbox('door', { title: 'The brass door' });
    const { game, input } = enableCtrlClick(fixture);
    const onSceneClick = vi.spyOn(fixture.scene, 'onClick');

    Game.prototype.onMouseClick.call(
      game,
      GAME_DESIGN_WIDTH / 2 + 5,
      GAME_DESIGN_HEIGHT / 2 + 5,
      true
    );

    expect(input.value).toBe('LOOK AT The brass door');
    expect(input.selectionStart).toBe(input.value.length);
    expect(onSceneClick).not.toHaveBeenCalled();
    expect(game.commandKnowledge.getDisclosedObjects()).toContainEqual({
      sceneId: 'hall',
      objectId: target.name,
      title: 'The brass door',
    });
    expect(game.focusCommandInput).toHaveBeenCalledOnce();
  });

  it('suppresses movement when Ctrl+click lands on empty space', () => {
    const fixture = createSceneFixture('hall');
    const player = fixture.addPlayer();
    const { game, input } = enableCtrlClick(fixture, 'OPEN');
    const move = vi.spyOn(player, 'moveTo');

    Game.prototype.onMouseClick.call(game, 0, 0, true);

    expect(input.value).toBe('OPEN');
    expect(move).not.toHaveBeenCalled();
  });

  it('suppresses actions and insertion for hidden objects', () => {
    const fixture = createSceneFixture('hall');
    const hidden = fixture.addTriggerbox('hidden', { title: 'Hidden door' });
    hidden.hidden = 'lookable' as any;
    const player = fixture.addPlayer();
    const { game, input } = enableCtrlClick(fixture, 'OPEN');
    const move = vi.spyOn(player, 'moveTo');

    Game.prototype.onMouseClick.call(
      game,
      GAME_DESIGN_WIDTH / 2 + 5,
      GAME_DESIGN_HEIGHT / 2 + 5,
      true
    );

    expect(input.value).toBe('OPEN');
    expect(move).not.toHaveBeenCalled();
    expect(game.commandKnowledge.getDisclosedObjects()).toEqual([]);
  });

  it('does not expose a title from an inactive subscene', () => {
    const fixture = createSceneFixture('hall');
    const root = fixture.addTriggerbox('DrawerZone', {
      components: [{ type: 'Subscene', targetGroupId: 'DrawerZone' }],
    });
    const target = fixture.addEntity('inside_drawer', {
      title: 'Secret note',
      spatial: { parentNodeId: root.name, relation: 'in' },
    });
    target.x = 40;
    target.layer = 2;
    const { game, input } = enableCtrlClick(fixture, 'EXAMINE');

    Game.prototype.onMouseClick.call(
      game,
      GAME_DESIGN_WIDTH / 2 + 45,
      GAME_DESIGN_HEIGHT / 2 + 5,
      true
    );

    expect(input.value).toBe('EXAMINE');
    expect(game.commandKnowledge.getDisclosedObjects()).toEqual([]);
  });

  it('keeps ordinary scene clicking when the preference is OFF', () => {
    const fixture = createSceneFixture('hall');
    fixture.addTriggerbox('door', { title: 'The brass door' });
    const { game, input } = enableCtrlClick(fixture, 'OPEN');
    Object.defineProperty(game, 'commandAutocompletionEnabled', {
      configurable: true,
      value: false,
    });

    Game.prototype.onMouseClick.call(
      game,
      GAME_DESIGN_WIDTH / 2 + 5,
      GAME_DESIGN_HEIGHT / 2 + 5,
      true
    );

    expect(input.value).toBe('OPEN');
    expect(fixture.messages).toContain(
      fixture.game.text('engine.click_you_see', { title: 'The brass door' })
    );
  });

  it('keeps the existing multiargument command suffix intact', () => {
    const fixture = createSceneFixture('hall');
    fixture.addTriggerbox('door', { title: 'The brass door' });
    const { game, input } = enableCtrlClick(fixture, 'USE the key ON old door WITH lock');
    input.setSelectionRange(input.value.indexOf('old') + 1, input.value.indexOf('old') + 1);

    Game.prototype.onMouseClick.call(
      game,
      GAME_DESIGN_WIDTH / 2 + 5,
      GAME_DESIGN_HEIGHT / 2 + 5,
      true
    );

    expect(input.value).toBe('USE the key ON The brass door WITH lock');
    expect(input.selectionStart).toBe('USE the key ON The brass door'.length);
  });

  it('builds a two-object command through inventory and scene clicks without submitting it', () => {
    const fixture = createSceneFixture('hall');
    const key = fixture.addEntity('key', { title: 'the key' });
    fixture.addTriggerbox('door', { title: 'the door' });
    const { game, input } = enableCtrlClick(fixture, 'USE');
    game.submitGameplayInput = vi.fn();

    expect(
      game.insertCommandTitleFromClick('the key', key.name, COMMAND_KNOWLEDGE_INVENTORY_SCOPE)
    ).toBe(true);
    expect(input.value).toBe('USE the key');
    input.value = 'USE the key ON';
    input.setSelectionRange(input.value.length, input.value.length);

    Game.prototype.onMouseClick.call(
      game,
      GAME_DESIGN_WIDTH / 2 + 5,
      GAME_DESIGN_HEIGHT / 2 + 5,
      true
    );

    expect(input.value).toBe('USE the key ON the door');
    expect(game.submitGameplayInput).not.toHaveBeenCalled();
  });
});
