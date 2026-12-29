import { describe, expect, it, vi } from 'vitest';
import { createParserFixture } from '../fixtures/parserFactory';
import { CommandKnowledge } from '../../src/mechanics/CommandKnowledge';
import { createDefaultQuestSettings } from '../../src/core/displaySettings';

const attachKnowledge = (fixture: ReturnType<typeof createParserFixture>) => {
  const knowledge = new CommandKnowledge();
  (fixture.game as any).commandKnowledge = knowledge;
  return knowledge;
};

describe('CommandKnowledge integration', () => {
  it.each(['GO', 'WALK', 'MOVE'])(
    'learns %s and its longer expression when a new command replaces a clarification',
    async (verb) => {
      const fixture = createParserFixture();
      fixture.addPlayer();
      fixture.addEntity('door', { title: 'Door' });
      const knowledge = attachKnowledge(fixture);
      await fixture.run('GO');
      expect(fixture.parser.pendingState).not.toBeNull();
      expect(knowledge.toJSON().expressions.go).toMatchObject({ original: 'GO', count: 1 });
      knowledge.reset();
      await fixture.run(`${verb} TO door`);
      const state = knowledge.toJSON();
      expect(state.expressions[verb.toLowerCase()]).toMatchObject({ original: verb, count: 1 });
      expect(state.expressions[`${verb.toLowerCase()} to`]).toMatchObject({ count: 1 });
      expect(state.sequence).toBe(1);
    }
  );
  it('continues learning while Command Autocompletion is OFF and retains it when turned back on', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    fixture.addEntity('key', { title: 'Key', description: 'A brass key.' });
    const knowledge = attachKnowledge(fixture);
    fixture.game.settings = createDefaultQuestSettings();
    fixture.game.settings.commandAutocompletion = false;

    await fixture.run('look key');

    expect(knowledge.toJSON().expressions.look).toMatchObject({ count: 1, original: 'look' });
    fixture.game.settings.commandAutocompletion = true;
    expect(knowledge.toJSON().expressions.look).toMatchObject({ count: 1, original: 'look' });
  });

  it('records accepted regex commands, multiword forms, generalized patterns, and deduplicates', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    fixture.addEntity('key', { title: 'Key', description: 'A brass key.' });
    fixture.addEntity('table', { title: 'Wooden table', description: 'A table.' });
    const knowledge = attachKnowledge(fixture);

    await fixture.run('look key');
    await fixture.run('look under wooden table');
    await fixture.run('look key');

    const state = knowledge.toJSON();
    expect(state.expressions.look).toMatchObject({ count: 3, original: 'look' });
    expect(state.patterns['look <object>']).toMatchObject({ count: 2 });
    expect(state.patterns['look under <object>']).toMatchObject({ count: 1 });
    expect(state.sequence).toBe(3);
  });

  it('records accepted plans even when the action fails, and ignores unknown input', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    const knowledge = attachKnowledge(fixture);

    await fixture.run('look nonexistent thing');
    await fixture.run('SENSEI');

    expect(knowledge.toJSON().sequence).toBe(1);
    expect(knowledge.toJSON().expressions.look).toMatchObject({ count: 1 });
  });

  it('records a valid LLM plan and does not learn its custom action identifier', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    fixture.game.console.parserLlmEnabled = true;
    fixture.game.console.parserCascade1ForceLlm = true;
    fixture.addEntity('key', { title: 'Key', description: 'A brass key.' });
    const knowledge = attachKnowledge(fixture);
    const parse = vi.fn().mockResolvedValue({
      stage: 'llm-v3',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'key' }] },
      debug: {
        rawInput: 'LOOK AT the key',
        normalizedInput: 'LOOK AT the key',
        verb: 'LOOK',
        noun: 'key',
        intent: 'look',
      },
    });
    fixture.parser.llmCascade.parse = parse;

    await fixture.parser.parse('LOOK AT the key');

    expect(knowledge.toJSON().expressions.look).toMatchObject({ count: 1 });
    expect(parse).toHaveBeenCalledTimes(1);
    expect(knowledge.toJSON().expressions).not.toHaveProperty('runCustomCommand');
  });

  it('records a genuine NLP cascade plan', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    fixture.game.console.parserStage1Enabled = false;
    fixture.game.console.parserStage2Enabled = true;
    const knowledge = attachKnowledge(fixture);
    fixture.parser.nlpCascade.parse = vi.fn().mockResolvedValue({
      stage: 'nlp-v2',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'key' }] },
      debug: {
        rawInput: 'LOOK AT the key',
        normalizedInput: 'LOOK AT the key',
        verb: 'LOOK',
        noun: 'key',
        intent: 'look',
      },
    });

    await fixture.parser.parse('LOOK AT the key');

    expect(knowledge.toJSON().expressions.look).toMatchObject({ count: 1 });
  });

  it('registers a post-API LLM retry exactly once', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    fixture.game.console.parserLlmEnabled = true;
    fixture.addEntity('key', { title: 'Key', description: 'A brass key.' });
    const knowledge = attachKnowledge(fixture);
    const parse = vi.fn().mockResolvedValue({
      stage: 'llm-v3',
      output: { kind: 'plan', actions: [{ type: 'lookTarget', target: 'key' }] },
      debug: {
        rawInput: 'look shiny key',
        normalizedInput: 'LOOK SHINY KEY',
        verb: 'LOOK',
        noun: 'key',
        intent: 'look',
      },
    });
    fixture.parser.llmCascade.parse = parse;

    await fixture.parser.parse('look shiny key');

    expect(parse).toHaveBeenCalledTimes(1);
    expect(parse.mock.calls[0]?.[3]?.kind).toBe('post_api_not_found');
    expect(knowledge.toJSON().expressions.look).toMatchObject({ count: 1 });
    expect(knowledge.toJSON().sequence).toBe(1);
  });

  it('reset clears learned state', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    fixture.addEntity('key', { title: 'Key', description: 'A brass key.' });
    const knowledge = attachKnowledge(fixture);
    await fixture.run('look key');
    knowledge.reset();
    expect(knowledge.toJSON()).toEqual({
      expressions: {},
      patterns: {},
      disclosedObjects: {},
      sequence: 0,
    });
  });
});
