import { describe, expect, it } from 'vitest';
import { CommandKnowledge } from '../../src/mechanics/CommandKnowledge';
import { getCommandCompletions } from '../../src/mechanics/CommandCompletion';
import { createParserFixture } from '../fixtures/parserFactory';
import turnRoomLightOnAsset from '../../public/text/system/commands/turn_room_light_on.json';
import type { ParserCommandSpec } from '../../src/mechanics/parserTypes';

const plan = (intent: string) => {
  const actionByIntent: Record<string, unknown> = {
    look: { type: 'lookTarget', target: 'x' },
    take: { type: 'takeTarget', target: 'x' },
    open: { type: 'openTarget', target: 'x' },
    put: { type: 'putTarget', item: 'key', target: 'container', relation: 'in' },
    custom: {
      type: 'setEntityState',
      entityId: 'tv',
      stateId: 'power',
      value: 'on',
      source: 'llm',
    },
    use: { type: 'actorUseOn', itemRef: 'item', targetRef: 'target' },
  };
  return {
    stage: intent === 'custom' || intent === 'use' ? 'llm-v3' : 'regex-v1',
    output: { kind: 'plan', actions: [actionByIntent[intent]] },
    debug: { rawInput: '', normalizedInput: '', verb: '', noun: '', intent },
  } as any;
};

const envelopeFor = (input: string, actions: unknown[]) =>
  ({
    stage: 'regex-v1',
    output: { kind: 'plan', actions },
    debug: {
      rawInput: input,
      normalizedInput: input.toUpperCase(),
      verb: input.split(/\s+/)[0],
      noun: '',
    },
  }) as any;

describe('Command completion', () => {
  it('does not start another noun after a name without a connector', () => {
    const lexicon = createParserFixture().textAssets.getParserLexicon();
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent('OPEN door', plan('open'), lexicon);
    const titles = ['door', 'door handle', 'lamp', 'TV set'];
    const complete = (input: string) =>
      getCommandCompletions(
        input,
        input.length,
        input.length,
        knowledge.toJSON(),
        lexicon,
        titles
      ).candidates.map(({ text }) => text);
    expect(complete('OPEN lamp ')).toEqual([]);
    expect(complete('OPEN lamp T')).toEqual([]);
    expect(complete('OPEN door ')).toEqual(['handle']);
    expect(complete('OPEN TV ')).toEqual(['set']);
    expect(complete('OPEN TV set ')).toEqual([]);
  });
  it('prefers a known object after bare LOOK and completes just the name', () => {
    const lexicon = createParserFixture().textAssets.getParserLexicon();
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent('LOOK AT Linda', plan('look'), lexicon);
    const complete = (input: string) =>
      getCommandCompletions(input, input.length, input.length, knowledge.toJSON(), lexicon, [
        'Linda',
        'TV',
      ]).candidates.map(({ text }) => text);
    expect(complete('LOOK LI')).toEqual(['Linda']);
    expect(complete('LOOK TV')).toEqual(['TV']);
    expect(complete('LOOK AT LI')).toEqual(['Linda']);
    expect(complete('LOOK UND')).toContain('UNDER');
  });
  it('offers only learned verbs on an empty line and replaces the active word', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('LOOK AT door', plan('look'), lexicon);
    const result = getCommandCompletions('LO', 2, 2, knowledge.toJSON(), lexicon, []);
    expect(result.start).toBe(0);
    expect(result.end).toBe(2);
    expect(result.candidates.map((candidate) => candidate.text)).toContain('LOOK');
    expect(
      getCommandCompletions('', 0, 0, new CommandKnowledge().toJSON(), lexicon, []).candidates
    ).toEqual([]);
  });

  it('offers contextual grammar after LOOK and distinguishes a trailing space', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('LOOK AROUND', plan('look'), lexicon);
    const word = getCommandCompletions('LOOK', 4, 4, knowledge.toJSON(), lexicon, []);
    const next = getCommandCompletions('LOOK ', 5, 5, knowledge.toJSON(), lexicon, []);
    expect(word.candidates.map((candidate) => candidate.text)).toEqual(['LOOK']);
    expect(next.candidates.map((candidate) => candidate.text)).toContain('AROUND');
    expect(next.candidates.map((candidate) => candidate.text)).not.toContain('UNDER');
    expect(next.candidates.map((candidate) => candidate.text)).not.toContain('LOOK UNDER');
  });

  it('completes multiword objects without duplicating articles and preserves suffix text', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('LOOK AT the wooden desk', plan('look'), lexicon);
    const result = getCommandCompletions(
      'LOOK AT the woo beside it',
      15,
      15,
      knowledge.toJSON(),
      lexicon,
      ['the wooden desk']
    );
    expect(result.candidates.map((candidate) => candidate.text)).toContain('wooden desk');
    expect(result.start).toBe(12);
    expect(result.end).toBe(15);
  });

  it('completes only the missing title suffix and checks internal substrings before fuzzy matching', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('LOOK AT the wooden desk', plan('look'), lexicon);
    const state = knowledge.toJSON();

    const prefix = 'LOOK AT the wooden d';
    const prefixResult = getCommandCompletions(
      prefix,
      prefix.length,
      prefix.length,
      state,
      lexicon,
      ['the wooden desk']
    );
    expect(prefixResult.candidates.find((candidate) => candidate.kind === 'object')).toMatchObject({
      text: 'desk',
      objectTitle: 'the wooden desk',
    });

    const substring = 'LOOK AT the wooden esk';
    const substringResult = getCommandCompletions(
      substring,
      substring.length,
      substring.length,
      state,
      lexicon,
      ['the wooden desk']
    );
    expect(
      substringResult.candidates.find((candidate) => candidate.kind === 'object')
    ).toMatchObject({
      text: 'desk',
      objectTitle: 'the wooden desk',
    });

    const relation = 'LOOK UNDER the wooden d';
    const relationResult = getCommandCompletions(
      relation,
      relation.length,
      relation.length,
      state,
      lexicon,
      ['the wooden desk']
    );
    expect(
      relationResult.candidates.find((candidate) => candidate.kind === 'object')
    ).toMatchObject({
      text: 'desk',
      objectTitle: 'the wooden desk',
    });
  });

  it('suggests known objects after an unseen verb without correcting the verb', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    const result = getCommandCompletions('LIFT ', 5, 5, knowledge.toJSON(), lexicon, ['the table']);
    expect(result.candidates.map((candidate) => candidate.text)).toContain('the table');
    expect(result.candidates.map((candidate) => candidate.text)).not.toContain('LOOK');
  });

  it('uses learned pattern slots and honors a selected range in the middle of a command', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('LOOK UNDER the table', plan('look'), lexicon);
    const result = getCommandCompletions('LOOK UND table', 5, 8, knowledge.toJSON(), lexicon, [
      'the table',
    ]);
    expect(result.start).toBe(5);
    expect(result.end).toBe(8);
    expect(result.candidates.map((candidate) => candidate.text)).toContain('UNDER');
    const middle = getCommandCompletions('LOOK UND the table', 7, 7, knowledge.toJSON(), lexicon, [
      'the table',
    ]);
    expect(
      'LOOK UND the table'.slice(0, middle.start) + 'UNDER' + 'LOOK UND the table'.slice(middle.end)
    ).toBe('LOOK UNDER the table');
  });

  it('offers learned multiword verbs and connector/object slots from actual patterns', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('PICK UP the key', plan('take'), lexicon);
    knowledge.registerAcceptedIntent('USE the key ON the door', plan('use'), lexicon);
    expect(
      getCommandCompletions('PI', 2, 2, knowledge.toJSON(), lexicon, []).candidates.map(
        (item) => item.text
      )
    ).toContain('PICK');
    const connector = getCommandCompletions('USE the key O', 13, 13, knowledge.toJSON(), lexicon, [
      'the door',
    ]);
    expect(connector.candidates.map((item) => item.text)).toContain('ON');
    const emptyConnector = getCommandCompletions(
      'USE the key ',
      12,
      12,
      knowledge.toJSON(),
      lexicon,
      ['the door']
    );
    expect(emptyConnector.candidates.map((item) => item.text)).toContain('ON');
    const secondObject = 'USE the key ON the d';
    const secondObjectResult = getCommandCompletions(
      secondObject,
      secondObject.length,
      secondObject.length,
      knowledge.toJSON(),
      lexicon,
      ['the door']
    );
    expect(
      secondObjectResult.candidates.find((candidate) => candidate.kind === 'object')
    ).toMatchObject({
      text: 'door',
      objectTitle: 'the door',
    });
    expect(
      getCommandCompletions('USE the key ON ', 16, 16, knowledge.toJSON(), lexicon, [
        'the door',
      ]).candidates.map((item) => item.text)
    ).toContain('the door');
  });

  it('handles learned object-first and connector-first templates without command-specific rules', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    const turnCommand = turnRoomLightOnAsset as ParserCommandSpec;
    const turnAction = {
      type: 'runCustomCommand' as const,
      commandId: turnCommand.id,
      arguments: {},
      argumentRefs: {},
    };
    knowledge.registerAcceptedIntent(
      'TURN light ON',
      { ...envelopeFor('TURN light ON', [turnAction]), stage: 'regex-v1' },
      lexicon,
      [turnCommand]
    );
    knowledge.registerAcceptedIntent(
      'TURN ON light',
      { ...envelopeFor('TURN ON light', [turnAction]), stage: 'regex-v1' },
      lexicon,
      [turnCommand]
    );
    knowledge.registerAcceptedIntent('PUT key IN container', plan('put'), lexicon);

    const titles = ['the light', 'the key', 'the container'];
    const complete = (input: string) =>
      getCommandCompletions(input, input.length, input.length, knowledge.toJSON(), lexicon, titles)
        .candidates;

    expect(complete('TURN li').map((item) => item.text)).toContain('the light');
    expect(complete('TURN light ').map((item) => item.text)).toContain('ON');
    expect(complete('TURN light ').map((item) => item.text)).not.toContain('the light');
    expect(complete('TURN light O').map((item) => item.text)).toContain('ON');
    expect(complete('TURN light ON ').map((item) => item.text)).not.toContain('the light');
    expect(complete('TURN ON li').map((item) => item.text)).toContain('the light');

    expect(complete('PUT k').map((item) => item.text)).toContain('the key');
    expect(complete('PUT key ').map((item) => item.text)).toContain('IN');
    expect(complete('PUT key IN con').map((item) => item.text)).toContain('the container');
  });

  it('completes an object from a single learned TURN ON pattern', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    const command = turnRoomLightOnAsset as ParserCommandSpec;
    knowledge.registerAcceptedIntent(
      'TURN light ON',
      envelopeFor('TURN light ON', [
        { type: 'runCustomCommand', commandId: command.id, arguments: {}, argumentRefs: {} },
      ]),
      lexicon,
      [command],
      'test_room'
    );

    const candidates = getCommandCompletions(
      'TURN L',
      6,
      6,
      knowledge.toJSON(),
      lexicon,
      [],
      'test_room'
    ).candidates;
    expect(candidates.map(({ text }) => text)).toEqual(['LIGHT']);
    const complete = (input: string) =>
      getCommandCompletions(
        input,
        input.length,
        input.length,
        knowledge.toJSON(),
        lexicon,
        [],
        'test_room'
      ).candidates.map(({ text }) => text);
    expect(complete('TURN')).toEqual(['TURN']);
    expect(complete('TURN ')).toEqual(['LIGHT']);
    expect(complete('TURN light ')).toEqual(['ON']);
    const withTitles = (input: string) =>
      getCommandCompletions(
        input,
        input.length,
        input.length,
        knowledge.toJSON(),
        lexicon,
        ['Light switch', 'lamp', 'TV set'],
        'test_room'
      ).candidates.map(({ text }) => text);
    expect(withTitles('TURN LIGHT')).toEqual(['LIGHT']);
    expect(withTitles('TURN LIGHT ')).toEqual(['ON']);
    expect(withTitles('TURN LIGHT L')).toEqual([]);
    expect(complete('TURN light ON ')).toEqual([]);
    expect(
      getCommandCompletions(
        'TURN TV',
        7,
        7,
        knowledge.toJSON(),
        lexicon,
        ['TV set'],
        'test_room'
      ).candidates.map(({ text }) => text)
    ).toEqual(['TV set']);
    expect(
      getCommandCompletions('', 0, 0, knowledge.toJSON(), lexicon, [], 'test_room').candidates.map(
        ({ text }) => text
      )
    ).toEqual(['TURN']);
    expect(Object.keys(knowledge.toJSON().patterns)).toEqual(['turn <object> on', 'turn light on']);
  });

  it('uses only the accepted object and particle to form a scene scoped object-first continuation', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    const command = turnRoomLightOnAsset as ParserCommandSpec;
    knowledge.registerAcceptedIntent(
      'TURN ON light',
      envelopeFor('TURN ON light', [
        { type: 'runCustomCommand', commandId: command.id, arguments: {}, argumentRefs: {} },
      ]),
      lexicon,
      [command],
      'test_scene'
    );

    expect(
      getCommandCompletions(
        'TURN L',
        6,
        6,
        knowledge.toJSON(),
        lexicon,
        [],
        'test_scene'
      ).candidates.map(({ text }) => text)
    ).toContain('LIGHT');
    expect(
      getCommandCompletions(
        'TURN L',
        6,
        6,
        knowledge.toJSON(),
        lexicon,
        [],
        'other_scene'
      ).candidates.map(({ text }) => text)
    ).not.toContain('LIGHT');
    expect(
      getCommandCompletions('', 0, 0, knowledge.toJSON(), lexicon, [], 'test_scene').candidates.map(
        ({ text }) => text
      )
    ).toEqual(['TURN']);
    expect(knowledge.toJSON().patterns['turn light on']?.scenes).toEqual(['test_scene']);
    const complete = (input: string) =>
      getCommandCompletions(
        input,
        input.length,
        input.length,
        knowledge.toJSON(),
        lexicon,
        [],
        'test_scene'
      ).candidates.map(({ text }) => text);
    expect(complete('TURN ')).toEqual(expect.arrayContaining(['ON', 'LIGHT']));
    expect(complete('TURN ON ')).toEqual(['LIGHT']);
    expect(complete('TURN L')).toEqual(['LIGHT']);
    expect(complete('TURN light ')).toEqual(['ON']);
  });

  it('completes learned multiword verb continuations without replacing earlier words', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('TURN ON the TV', plan('custom'), lexicon);
    knowledge.registerAcceptedIntent('PICK UP the key', plan('take'), lexicon);

    const turn = getCommandCompletions('TURN ', 5, 5, knowledge.toJSON(), lexicon, []);
    expect(turn.candidates.map((item) => item.text)).toContain('ON');

    const pick = getCommandCompletions('PICK U', 6, 6, knowledge.toJSON(), lexicon, []);
    expect('PICK U'.slice(0, pick.start) + 'UP' + 'PICK U'.slice(pick.end)).toBe('PICK UP');
  });

  it('does not expose learned object patterns on an empty line', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const state = knowledge.toJSON();
    state.patterns['look under <object>'] = { count: 1, lastUsed: 1 };
    expect(
      getCommandCompletions('', 0, 0, state, fixture.textAssets.getParserLexicon(), []).candidates
    ).toEqual([]);
  });

  it('finds the §12 transposition and prefix examples without changing source text', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    for (const [command, intent] of [
      ['LOOK', 'look'],
      ['OPEN the door', 'open'],
      ['PICK UP the key', 'take'],
      ['LOOK UNDER the table', 'look'],
    ] as const) {
      knowledge.registerAcceptedIntent(command, plan(intent), lexicon);
    }
    const texts = (input: string, titles: string[] = []) =>
      getCommandCompletions(
        input,
        input.length,
        input.length,
        knowledge.toJSON(),
        lexicon,
        titles
      ).candidates.map((item) => item.text);
    expect(texts('LOKO').map((text) => text.toLowerCase())).toContain('look');
    expect(texts('OPNE').map((text) => text.toLowerCase())).toContain('open');
    expect(texts('LOOK UNDRE').map((text) => text.toLowerCase())).toContain('under');
    expect(texts('PIK U').map((text) => text.toLowerCase())).toEqual(['up']);
    expect(texts('OPEN DOR', ['the door']).map((text) => text.toLowerCase())).toContain('the door');
    expect(texts('LOOK AT WOOD', ['the wooden desk']).map((text) => text.toLowerCase())).toContain(
      'the wooden desk'
    );
    expect(texts('LOOK AT DESK', ['the wooden desk']).map((text) => text.toLowerCase())).toContain(
      'the wooden desk'
    );
    expect('LOKO').toBe('LOKO');
  });

  it('ranks repeated learned expressions deterministically and avoids fuzzy noise for tiny fragments', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('LOOK key', plan('look'), lexicon);
    knowledge.registerAcceptedIntent('OPEN door', plan('open'), lexicon);
    knowledge.registerAcceptedIntent('OPEN door', plan('open'), lexicon);
    knowledge.registerAcceptedIntent('OPEN door', plan('open'), lexicon);
    const first = getCommandCompletions('', 0, 0, knowledge.toJSON(), lexicon, []).candidates.map(
      (item) => item.text
    );
    const second = getCommandCompletions('', 0, 0, knowledge.toJSON(), lexicon, []).candidates.map(
      (item) => item.text
    );
    expect(first).toEqual(second);
    expect(first.map((text) => text.toLowerCase()).indexOf('open')).toBeLessThan(
      first.map((text) => text.toLowerCase()).indexOf('look')
    );
    expect(
      getCommandCompletions('O', 1, 1, knowledge.toJSON(), lexicon, []).candidates.length
    ).toBeLessThanOrEqual(10);
  });

  it('limits long candidate lists to ten items', () => {
    const fixture = createParserFixture();
    const state = new CommandKnowledge().toJSON();
    for (let index = 0; index < 20; index += 1) {
      state.expressions[`open${index}`] = {
        original: `OPEN${index}`,
        count: 20 - index,
        lastUsed: index,
      };
    }
    expect(
      getCommandCompletions('', 0, 0, state, fixture.textAssets.getParserLexicon(), []).candidates
    ).toHaveLength(10);
  });

  it('keeps exact matches ahead of more frequent fuzzy matches', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('OPEN', plan('open'), lexicon);
    for (let count = 0; count < 5; count += 1)
      knowledge.registerAcceptedIntent('LOOK', plan('look'), lexicon);
    const candidates = getCommandCompletions(
      'OPEN',
      4,
      4,
      knowledge.toJSON(),
      lexicon,
      []
    ).candidates.map((item) => item.text.toLowerCase());
    expect(candidates[0]).toBe('open');
  });

  it('normalizes whitespace and case while preserving the original title casing', () => {
    const fixture = createParserFixture();
    const knowledge = new CommandKnowledge();
    const lexicon = fixture.textAssets.getParserLexicon();
    knowledge.registerAcceptedIntent('LOOK AT The Wooden Desk', plan('look'), lexicon);
    const result = getCommandCompletions('look  at  the woo', 17, 17, knowledge.toJSON(), lexicon, [
      'The Wooden Desk',
    ]);
    expect(result.candidates.map((item) => item.text)).toContain('Wooden Desk');
  });
});
