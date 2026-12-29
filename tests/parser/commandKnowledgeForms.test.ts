import { describe, expect, it } from 'vitest';
import lexiconAsset from '../../public/text/system/parser-lexicon.json';
import turnRoomLightOnAsset from '../../public/text/system/commands/turn_room_light_on.json';
import { CommandKnowledge } from '../../src/mechanics/CommandKnowledge';
import type {
  ParserCascadeEnvelope,
  ParserCommandSpec,
  ParserToolAction,
} from '../../src/mechanics/parserTypes';
import type { ParserLexiconAsset } from '../../src/mechanics/parserLanguage';
import { createParserFixture } from '../fixtures/parserFactory';

const lexicon = lexiconAsset as ParserLexiconAsset;

function envelope(input: string, actions: ParserToolAction[]): ParserCascadeEnvelope {
  return {
    stage: 'regex-v1',
    output: { kind: 'plan', actions },
    debug: {
      rawInput: input,
      normalizedInput: input.toUpperCase(),
      verb: input.split(/\s+/)[0],
      noun: '',
    },
  } as ParserCascadeEnvelope;
}

describe('CommandKnowledge learned forms', () => {
  it('records LOOK and LOOK AROUND from one accepted command with one usage position', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'LOOK AROUND the office',
      envelope('LOOK AROUND the office', [{ type: 'lookScene' }]),
      lexicon
    );
    const state = knowledge.toJSON();
    expect(Object.keys(state.expressions)).toEqual(['look', 'look around']);
    expect(state.sequence).toBe(1);
    expect(state.patterns['look around'].count).toBe(1);
  });

  it('learns PICK UP and keeps authored TURN ON/OFF object names out', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'PICK UP key',
      envelope('PICK UP key', [{ type: 'takeTarget', target: 'key' }]),
      lexicon
    );
    expect(knowledge.toJSON().expressions['pick up']).toBeDefined();
    const commands = [
      { id: 'turn_tv_on', phrases: ['turn on tv'], arguments: [], plan: [] },
      { id: 'turn_tv_off', phrases: ['turn off tv'], arguments: [], plan: [] },
    ] as ParserCommandSpec[];
    const action = {
      type: 'runCustomCommand' as const,
      commandId: 'turn_tv_on',
      arguments: {},
      argumentRefs: {},
    };
    knowledge.registerAcceptedIntent(
      'TURN ON TV',
      envelope('TURN ON TV', [action]),
      lexicon,
      commands
    );
    knowledge.registerAcceptedIntent(
      'TURN OFF TV',
      envelope('TURN OFF TV', [{ ...action, commandId: 'turn_tv_off' }]),
      lexicon,
      commands
    );
    const state = knowledge.toJSON();
    expect(state.expressions['turn on']).toBeDefined();
    expect(state.expressions['turn off']).toBeDefined();
    expect(JSON.stringify(state).toLowerCase()).not.toContain('tv');

    knowledge.registerAcceptedIntent(
      'TURN ON television',
      {
        ...envelope('TURN ON television', [
          {
            type: 'setEntityState',
            entityId: 'television',
            stateId: 'power',
            value: 'on',
            source: 'llm',
          },
        ]),
        stage: 'llm-v3',
      },
      lexicon
    );
    expect(knowledge.toJSON().expressions['turn on']).toBeDefined();
    expect(JSON.stringify(knowledge.toJSON()).toLowerCase()).not.toContain('television');
  });

  it('tracks multiple object slots around a configured relation marker', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'LOOK key in drawer',
      envelope('LOOK key in drawer', [
        { type: 'lookRelationTarget', relation: 'in', anchor: 'drawer' },
      ]),
      lexicon
    );
    expect(knowledge.toJSON().patterns['look <object> in <object>'].count).toBe(1);
  });

  it('generalizes object-first and connector-first custom command forms', () => {
    const knowledge = new CommandKnowledge();
    const turnCommand = turnRoomLightOnAsset as ParserCommandSpec;
    const turnAction = {
      type: 'runCustomCommand' as const,
      commandId: turnCommand.id,
      arguments: {},
      argumentRefs: {},
    };

    knowledge.registerAcceptedIntent(
      'TURN light ON',
      envelope('TURN light ON', [turnAction]),
      lexicon,
      [turnCommand]
    );
    knowledge.registerAcceptedIntent(
      'TURN ON light',
      envelope('TURN ON light', [turnAction]),
      lexicon,
      [turnCommand]
    );
    knowledge.registerAcceptedIntent(
      'PUT key IN box',
      envelope('PUT key IN box', [
        { type: 'putTarget', item: 'key', target: 'box', relation: 'in' },
      ]),
      lexicon
    );

    const { expressions, patterns } = knowledge.toJSON();
    expect(expressions.turn).toBeDefined();
    expect(patterns['turn <object> on']).toMatchObject({ count: 1 });
    expect(patterns['turn on <object>']).toMatchObject({ count: 1 });
    expect(patterns['put <object> in <object>']).toMatchObject({ count: 1 });
  });

  it('uses the real parser plan and noun debug field without swallowing PUT connectors', async () => {
    const fixture = createParserFixture();
    fixture.addPlayer();
    const key = fixture.addEntity('key', {
      title: 'Key',
      components: [{ type: 'Item', ignoreDistance: true }],
    });
    fixture.scene.removeEntity(key);
    fixture.game.inventory.push(key);
    fixture.addEntity('box', {
      title: 'Box',
      components: [{ type: 'Inventory', capacity: 2, groups: [], items: [] }],
    });
    const knowledge = new CommandKnowledge();
    (fixture.game as unknown as { commandKnowledge: CommandKnowledge }).commandKnowledge =
      knowledge;

    await fixture.run('put key in box');

    expect(knowledge.toJSON().patterns['put <object> in <object>']).toMatchObject({ count: 1 });
  });

  it('learns an LLM validated user verb without storing its object names', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'USE key ON door',
      {
        ...envelope('USE key ON door', [
          { type: 'actorUseOn', itemRef: 'item', targetRef: 'target' },
        ]),
        stage: 'llm-v3',
      },
      lexicon
    );
    expect(knowledge.toJSON().expressions.use).toBeDefined();
    expect(knowledge.toJSON().patterns['use <object> on <object>'].count).toBe(1);
    expect(JSON.stringify(knowledge.toJSON()).toLowerCase()).not.toContain('key');
    expect(JSON.stringify(knowledge.toJSON()).toLowerCase()).not.toContain('door');
  });

  it('does not learn an unfamiliar verb or a lexicon verb with a mismatched validated action', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'LIFT the table',
      { ...envelope('LIFT the table', [{ type: 'lookTarget', target: 'table' }]), stage: 'llm-v3' },
      lexicon
    );
    knowledge.registerAcceptedIntent(
      'LOOK at the table',
      {
        ...envelope('LOOK at the table', [{ type: 'openTarget', target: 'table' }]),
        stage: 'llm-v3',
      },
      lexicon
    );
    expect(knowledge.toJSON().sequence).toBe(0);
    expect(knowledge.toJSON().expressions).toEqual({});
  });

  it('keeps relation words inside a semantic object argument within one slot', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'LOOK AT the man in the moon',
      envelope('LOOK AT the man in the moon', [
        { type: 'lookTarget', target: 'the man in the moon' },
      ]),
      lexicon
    );
    expect(knowledge.toJSON().patterns['look at <object>'].count).toBe(1);
    expect(knowledge.toJSON().patterns).not.toHaveProperty('look at <object> in <object>');
  });

  it('does not learn a narration-only plan', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'USE key ON door',
      envelope('USE key ON door', [{ type: 'showText', message: 'No.' }]),
      lexicon
    );
    expect(knowledge.toJSON().expressions).toEqual({});
  });

  it('strips configured polite prefixes before learning the verb and pattern', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'please look at the door',
      envelope('please look at the door', [{ type: 'lookTarget', target: 'door' }]),
      lexicon
    );
    knowledge.registerAcceptedIntent(
      'could you open the door',
      envelope('could you open the door', [{ type: 'openTarget', target: 'door' }]),
      lexicon
    );
    expect(knowledge.toJSON().expressions.look).toBeDefined();
    expect(knowledge.toJSON().expressions.open).toBeDefined();
    expect(knowledge.toJSON().expressions).not.toHaveProperty('please');
    expect(knowledge.toJSON().expressions).not.toHaveProperty('could');
    expect(knowledge.toJSON().patterns['look at <object>'].count).toBe(1);
  });

  it('keeps the user’s actual parser synonym when its semantic action matches', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'INSPECT the door',
      envelope('INSPECT the door', [{ type: 'examineTarget', target: 'door' }]),
      lexicon
    );
    expect(knowledge.toJSON().expressions.inspect).toMatchObject({ original: 'INSPECT' });
    expect(knowledge.toJSON().expressions).not.toHaveProperty('examine');
  });

  it('preserves supported non-spatial connectors in multi-object patterns', () => {
    const knowledge = new CommandKnowledge();
    knowledge.registerAcceptedIntent(
      'GIVE key TO guard',
      envelope('GIVE key TO guard', [{ type: 'giveTarget', item: 'key', target: 'guard' }]),
      lexicon
    );
    expect(knowledge.toJSON().patterns['give <object> to <object>'].count).toBe(1);
  });
});
