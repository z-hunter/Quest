import { describe, expect, it } from 'vitest';
import {
  buildParserCommandCatalog,
  findCommandOverride,
  isCommandInScene,
  matchParserCommandSpec,
} from '../../src/mechanics/parserCommands';
import type { ParserCommandSpec } from '../../src/mechanics/parserTypes';

const command = (
  id: string,
  phrases: string[],
  scenes?: string[],
  override?: ParserCommandSpec['override']
): ParserCommandSpec => ({
  id,
  phrases,
  arguments: [],
  plan: [],
  scenes,
  override,
});

describe('parser command catalog', () => {
  it('prefers local commands, then matches the longest phrase in scope', () => {
    const global = command('global', ['look', 'look under']);
    const local = command('local', ['look'], ['room']);

    expect(matchParserCommandSpec('look under rug', [global], 'room')?.matchedPhrase).toBe(
      'look under'
    );
    expect(matchParserCommandSpec('look under rug', [global, local], 'room')?.command.id).toBe(
      'local'
    );
    expect(matchParserCommandSpec('look under rug', [global, local], 'other')?.matchedPhrase).toBe(
      'look under'
    );
  });

  it('removes all commands in duplicate id, overlapping phrase, and structural-key conflicts', () => {
    const commands = [
      command('same', ['one']),
      command('SAME', ['two']),
      command('third', ['same phrase'], ['room', 'hall']),
      command('fourth', ['same phrase'], ['hall']),
      command('look_a', ['inspect a'], ['room'], {
        action: 'look',
        targetId: 'tv',
        relation: 'under',
      }),
      command('look_b', ['inspect b'], ['room'], {
        action: 'look',
        targetId: 'tv',
        relation: 'under',
      }),
    ];
    const catalog = buildParserCommandCatalog(commands);

    expect(catalog.commands).toEqual([]);
    expect(catalog.diagnostics).toHaveLength(3);
  });

  it('keeps global and scene-scoped commands with the same phrase', () => {
    const global = command('global', ['inspect'], undefined);
    const local = command('local', ['inspect'], ['room']);
    const catalog = buildParserCommandCatalog([global, local]);

    expect(catalog.commands).toEqual([global, local]);
    expect(catalog.diagnostics).toEqual([]);
    expect(matchParserCommandSpec('inspect', catalog.commands, 'room')?.command.id).toBe('local');
  });

  it('prefers a scene-scoped override over a global override with the same key', () => {
    const global = command('global', [], undefined, {
      action: 'look',
      targetId: 'desk',
      relation: 'under',
    });
    const local = command('local', [], ['room'], {
      action: 'look',
      targetId: 'desk',
      relation: 'under',
    });
    const catalog = buildParserCommandCatalog([global, local]);

    expect(catalog.commands).toEqual([global, local]);
    expect(findCommandOverride(catalog.commands, 'room', 'look', 'desk', 'under')).toBe(local);
  });

  it('matches scene membership and authored overrides', () => {
    const global = command('global', []);
    const local = command('local', [], ['room'], {
      action: 'examine',
      targetId: 'tv',
      relation: 'in',
    });

    expect(isCommandInScene(global, 'other')).toBe(true);
    expect(isCommandInScene(local, 'other')).toBe(false);
    expect(findCommandOverride([global, local], 'room', 'examine', 'tv', 'in')).toBe(local);
    expect(findCommandOverride([global, local], 'room', 'examine', 'tv', 'under')).toBeNull();
  });

  it('uses all-relations EXAMINE only as a relative fallback after exact matching', () => {
    const broad = command('broad', [], ['room'], {
      action: 'examine',
      targetId: 'sofa',
      allRelations: true,
    });
    const exact = command('exact', [], ['room'], {
      action: 'examine',
      targetId: 'sofa',
      relation: 'under',
    });

    expect(findCommandOverride([broad], 'room', 'examine', 'sofa', 'in', true)).toBe(broad);
    expect(findCommandOverride([broad], 'room', 'examine', 'sofa', 'in')).toBeNull();
    expect(findCommandOverride([broad, exact], 'room', 'examine', 'sofa', 'under', true)).toBe(
      exact
    );
  });
});
