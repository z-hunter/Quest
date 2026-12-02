import type { ParserCommandSpec } from './parserTypes';
import type { SpatialRelationType } from '../scene/spatialTypes';

export type ParserCommandMatch = {
  command: ParserCommandSpec;
  matchedPhrase: string;
  remainder: string;
  argumentValues: Record<string, string | null>;
};

export function isCommandInScene(command: ParserCommandSpec, sceneId: string): boolean {
  return !command.scenes?.length || command.scenes.includes(sceneId);
}

export function findCommandOverride(
  commands: ParserCommandSpec[],
  sceneId: string,
  action: 'look' | 'examine',
  targetId: string,
  relation?: SpatialRelationType,
  allowAllRelationsFallback = false
): ParserCommandSpec | null {
  const findInScope = (predicate: (command: ParserCommandSpec) => boolean) =>
    commands.find((command) => command.scenes?.includes(sceneId) && predicate(command)) ||
    commands.find((command) => !command.scenes?.length && predicate(command)) ||
    null;
  const exact = findInScope(
    (command) =>
      command.override?.action === action &&
      command.override.targetId === targetId &&
      command.override.relation === relation
  );
  if (exact || !allowAllRelationsFallback || !relation) return exact || null;
  return (
    findInScope(
      (command) =>
        command.override?.action === action &&
        command.override.targetId === targetId &&
        command.override.relation === undefined &&
        command.override.allRelations === true
    ) || null
  );
}

function overlapsScope(a: ParserCommandSpec, b: ParserCommandSpec): boolean {
  if (!a.scenes?.length || !b.scenes?.length) return !a.scenes?.length && !b.scenes?.length;
  return a.scenes.some((scene) => b.scenes?.includes(scene));
}

export function buildParserCommandCatalog(commands: ParserCommandSpec[]): {
  commands: ParserCommandSpec[];
  diagnostics: string[];
} {
  const conflicts = new Set<number>();
  const diagnostics: string[] = [];
  for (let i = 0; i < commands.length; i += 1) {
    for (let j = i + 1; j < commands.length; j += 1) {
      const a = commands[i];
      const b = commands[j];
      const reason =
        a.id.trim().toLowerCase() === b.id.trim().toLowerCase()
          ? 'duplicate id'
          : overlapsScope(a, b) &&
              a.phrases.some((phrase) =>
                b.phrases.some(
                  (other) => phrase.trim().toLowerCase() === other.trim().toLowerCase()
                )
              )
            ? 'duplicate phrase'
            : overlapsScope(a, b) &&
                a.override &&
                b.override &&
                a.override.action === b.override.action &&
                a.override.targetId === b.override.targetId &&
                a.override.relation === b.override.relation
              ? 'duplicate structural key'
              : null;
      if (reason) {
        conflicts.add(i);
        conflicts.add(j);
        diagnostics.push(`Conflicting parser commands '${a.id}' and '${b.id}': ${reason}.`);
      }
    }
  }
  return { commands: commands.filter((_command, index) => !conflicts.has(index)), diagnostics };
}

function sortByLengthDesc(values: string[]): string[] {
  return [...values].sort((a, b) => b.length - a.length);
}

function startsWithPhrase(input: string, phrase: string): boolean {
  if (input === phrase) return true;
  return input.startsWith(`${phrase} `);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findSeparatorMatch(
  input: string,
  separators: string[]
): { index: number; separator: string } | null {
  const lowered = input.toLowerCase();
  let bestMatch: { index: number; separator: string } | null = null;

  for (const separator of separators) {
    const normalized = separator.trim().toLowerCase();
    if (!normalized) continue;
    const pattern = new RegExp(`\\s+${escapeRegex(normalized)}\\s+`, 'i');
    const match = pattern.exec(lowered);
    if (!match || match.index < 0) continue;

    if (!bestMatch || match.index < bestMatch.index) {
      bestMatch = { index: match.index, separator: separator.trim() };
    }
  }

  return bestMatch;
}

function extractArgumentValues(
  command: ParserCommandSpec,
  remainder: string
): Record<string, string | null> {
  const values: Record<string, string | null> = {};
  const args = command.arguments || [];

  if (!args.length) {
    return values;
  }

  let cursor = remainder.trim();

  for (let index = 0; index < args.length; index += 1) {
    const current = args[index];
    const next = args[index + 1];

    if (!next) {
      values[current.name] = cursor || null;
      continue;
    }

    const separators = (next.separatorsBefore || []).map((item) => item.trim()).filter(Boolean);
    if (!separators.length) {
      values[current.name] = cursor || null;
      cursor = '';
      continue;
    }

    const separatorMatch = findSeparatorMatch(cursor, separators);
    if (!separatorMatch) {
      values[current.name] = cursor || null;
      cursor = '';
      continue;
    }

    values[current.name] = cursor.slice(0, separatorMatch.index).trim() || null;

    const loweredCursor = cursor.toLowerCase();
    const separatorPattern = new RegExp(
      `\\s+${escapeRegex(separatorMatch.separator.toLowerCase())}\\s+`,
      'i'
    );
    const fullMatch = separatorPattern.exec(loweredCursor);
    cursor = fullMatch ? cursor.slice(fullMatch.index + fullMatch[0].length).trim() : '';
  }

  return values;
}

export function matchParserCommandSpec(
  input: string,
  commands: ParserCommandSpec[],
  sceneId?: string
): ParserCommandMatch | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const lowered = trimmed.toLowerCase();

  const localCommands =
    sceneId === undefined
      ? commands
      : commands.filter((command) => command.scenes?.includes(sceneId));
  const globalCommands =
    sceneId === undefined ? [] : commands.filter((command) => !command.scenes?.length);
  const candidates = [
    ...localCommands.map((command) => ({ command, scopeOrder: 0 })),
    ...globalCommands.map((command) => ({ command, scopeOrder: 1 })),
  ]
    .flatMap(({ command, scopeOrder }) =>
      sortByLengthDesc((command.phrases || []).map((item) => item.trim()).filter(Boolean)).map(
        (phrase) => ({ command, phrase, scopeOrder })
      )
    )
    .sort((a, b) => a.scopeOrder - b.scopeOrder || b.phrase.length - a.phrase.length);
  for (const { command, phrase } of candidates) {
    if (!startsWithPhrase(lowered, phrase.toLowerCase())) continue;
    return {
      command,
      matchedPhrase: phrase,
      remainder: trimmed.slice(phrase.length).trim(),
      argumentValues: extractArgumentValues(command, trimmed.slice(phrase.length).trim()),
    };
  }

  return null;
}
