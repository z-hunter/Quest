import { describe, expect, it } from 'vitest';
import { CommandKnowledge } from '../../src/mechanics/CommandKnowledge';
import { createGameSemanticFixture } from '../fixtures/gameSemanticFactory';

const acceptedLookPlan = {
  stage: 'regex-v1',
  output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'door' }] },
  debug: { rawInput: '', normalizedInput: '', verb: 'LOOK', noun: 'door', intent: 'look' },
} as any;

function suggestionsFor(
  hiddenSecret: boolean,
  secretPhrase: string
): { object: string[]; verbPrefix: string[] } {
  const fixture = createGameSemanticFixture('privacy_scene');
  const game = fixture.game as any;
  game.commandKnowledge = new CommandKnowledge();
  game.settings = { commandAutocompletion: true };
  game.requestedEditorMode = 'game';
  game.editor = null;
  game.spriteEditor = null;
  game.console = { isClosedModal: false };
  game.sceneManager.hasDeferredSceneScripts = false;

  const input = { value: '', selectionStart: 0, selectionEnd: 0, disabled: false };
  game.consoleInput = input;

  fixture.addEntity('door', { title: 'The brass door' });
  const secret = fixture.addEntity('secret_node', { title: 'The unlisted relay' });
  secret.hidden = hiddenSecret ? ('lookable' as any) : false;
  fixture.addEntity('unknown_visible_label', { title: 'The unlisted lever' });

  const knowledge = game.commandKnowledge as CommandKnowledge;
  const lexicon = fixture.textAssets.getParserLexicon();
  knowledge.registerAcceptedIntent('LOOK AT the brass door', acceptedLookPlan, lexicon);
  knowledge.registerDisclosedObject('privacy_scene', 'door', 'The brass door');

  fixture.textAssets.setParserCommands([
    {
      id: 'secret_authored_action',
      phrases: [secretPhrase],
      arguments: [],
      scenes: ['privacy_scene'],
      plan: [{ type: 'showText', text: 'Private author text.' }],
    } as any,
  ]);

  const probe = (value: string) => {
    input.value = value;
    input.selectionStart = value.length;
    input.selectionEnd = value.length;
    return game
      .getCommandCompletions()
      .candidates.map((candidate: { text: string }) => candidate.text);
  };

  return {
    object: probe('LOOK AT the '),
    verbPrefix: probe(secretPhrase.slice(0, 3)),
  };
}

describe('Command completion privacy', () => {
  it('keeps suggestions and their order independent of hidden state and secret authored commands', () => {
    const withHiddenSecret = suggestionsFor(true, 'OPEN THE UNLISTED RELAY');
    const withVisibleUndisclosedSecret = suggestionsFor(false, 'UNLOCK THE UNLISTED LEVER');

    expect(withVisibleUndisclosedSecret).toEqual(withHiddenSecret);
    expect(withHiddenSecret.object).toEqual(['brass door']);
    expect(withHiddenSecret.object.join(' ')).not.toMatch(/unlisted/i);
    expect(withVisibleUndisclosedSecret.object.join(' ')).not.toMatch(/unlisted/i);
    expect(withHiddenSecret.verbPrefix).toEqual([]);
    expect(withVisibleUndisclosedSecret.verbPrefix).toEqual([]);
  });
});
