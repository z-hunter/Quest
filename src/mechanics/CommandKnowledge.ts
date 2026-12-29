import type { ParserCascadeEnvelope, ParserCommandSpec, ParserToolAction } from './parserTypes';
import type { ParserIntentId, ParserLexiconAsset } from './parserLanguage';
import { matchStage1Intent } from './parserLanguage';

export type CommandKnowledgeStat = { count: number; lastUsed: number; original: string };
export type CommandKnowledgeState = {
  expressions: Record<string, CommandKnowledgeStat>;
  patterns: Record<string, Omit<CommandKnowledgeStat, 'original'> & { scenes?: string[] }>;
  sequence: number;
  disclosedObjects: Record<string, { sceneId: string; objectId: string; title: string }>;
};

export type DisclosedObject = { sceneId: string; objectId: string; title: string };
export const COMMAND_KNOWLEDGE_INVENTORY_SCOPE = '$inventory';

export function getGrammarParticles(lexicon: ParserLexiconAsset): string[] {
  return [
    ...new Set([
      ...Object.values(lexicon.relationMarkers || {})
        .flat()
        .filter(Boolean),
      'at',
      'to',
      'with',
      'from',
      'on',
      'off',
      'up',
      'down',
    ]),
  ];
}

export class CommandKnowledge {
  private state: CommandKnowledgeState = {
    expressions: {},
    patterns: {},
    sequence: 0,
    disclosedObjects: {},
  };

  registerDisclosedObject(sceneId: string, objectId: string, title: string): void {
    const resolvedTitle = title.trim();
    if (!sceneId || !objectId || !resolvedTitle) return;
    this.state.disclosedObjects[`${sceneId}\u0000${objectId}`] = {
      sceneId,
      objectId,
      title: resolvedTitle,
    };
  }

  getDisclosedObjects(): DisclosedObject[] {
    return Object.values(this.state.disclosedObjects);
  }

  registerAcceptedIntent(
    input: string,
    envelope: ParserCascadeEnvelope,
    lexicon: ParserLexiconAsset,
    commands: ParserCommandSpec[] = [],
    sceneId?: string
  ): void {
    if (envelope.output.kind !== 'plan' || !envelope.output.actions.length) return;
    const actionable = envelope.output.actions.some(
      (action) =>
        ![
          'showText',
          'llmClarification',
          'parserFailure',
          'setSceneParserNote',
          'setEntityParserNote',
        ].includes(action.type)
    );
    if (!actionable) return;
    const text = input.trim();
    if (!text || /^\s*(?:say(?:\s|$)|-)/i.test(text)) return;
    const politePrefix = (lexicon.politePrefixes || [])
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .find(
        (value) =>
          text.toLocaleLowerCase() === value.toLocaleLowerCase() ||
          text.toLocaleLowerCase().startsWith(`${value.toLocaleLowerCase()} `)
      );
    const commandText = politePrefix ? text.slice(politePrefix.length).trimStart() : text;
    const lowered = commandText.toLocaleLowerCase();
    const actions = envelope.output.actions;
    const intents = Object.keys(lexicon.stage1Aliases || {}) as ParserIntentId[];
    const prefixes = intents
      .flatMap((id) =>
        [...(lexicon.normalizationPrefixes?.[id] || []), ...(lexicon.stage1Aliases?.[id] || [])]
          .filter(Boolean)
          .map((value) => ({ value, intent: id }))
      )
      .sort((a, b) => b.value.length - a.value.length);
    const match = prefixes.find(
      ({ value }) =>
        lowered === value.toLocaleLowerCase() || lowered.startsWith(`${value.toLocaleLowerCase()} `)
    );
    let customPhrase: string | undefined;
    let customObjectArguments: string[] = [];
    let fixedSceneStatePhrase = false;
    let authoredCommandPhrases: string[] = [];
    if (actions.some((action) => action.type === 'runCustomCommand')) {
      const action = actions.find((item) => item.type === 'runCustomCommand');
      if (!action || action.type !== 'runCustomCommand') return;
      const command = commands.find((item) => item.id === action.commandId);
      authoredCommandPhrases = command?.phrases || [];
      const phrase = (command?.phrases || [])
        .filter(
          (value) =>
            value &&
            (lowered === value.toLocaleLowerCase() ||
              lowered.startsWith(`${value.toLocaleLowerCase()} `))
        )
        .sort((a, b) => b.length - a.length)[0];
      if (phrase) {
        const template = this.getCustomCommandTemplate(
          commandText,
          phrase,
          action.arguments || {},
          lexicon
        );
        customPhrase = template.prefix;
        customObjectArguments = template.objectArguments;
        fixedSceneStatePhrase =
          command?.arguments.length === 0 &&
          command.plan.some((step) => step.type === 'setSceneState');
      }
    }
    if (!match && !customPhrase && actions.some((action) => action.type === 'actorUseOn')) {
      customPhrase = commandText.match(/^\S+/)?.[0];
    }
    if (!match && !customPhrase && actions.some((action) => action.type === 'setEntityState')) {
      const stateTemplate = this.getStateActionTemplate(commandText, actions, lexicon);
      customPhrase = stateTemplate?.prefix;
      customObjectArguments = stateTemplate?.objectArguments || [];
    }
    if (match && !this.hasMatchingIntentAction(match.intent, actions, !!customPhrase)) return;
    if (!match && !customPhrase) return;
    const lookAround = /^look\s+around\b/i.test(commandText);
    const prefixesToLearn = lookAround
      ? ['look', commandText.match(/^look\s+around/i)![0]]
      : [customPhrase || match!.value];
    const alias = matchStage1Intent(commandText, lexicon);
    if (
      !customPhrase &&
      alias &&
      alias.intent === match?.intent &&
      match.value.startsWith(`${alias.matchedAlias} `) &&
      !/\s+at$/i.test(match.value)
    ) {
      prefixesToLearn.unshift(alias.matchedAlias);
    }
    const objectArguments = [
      ...this.getObjectArguments(commandText, actions, envelope, lexicon),
      ...customObjectArguments,
    ];
    this.state.sequence += 1;
    for (const prefix of prefixesToLearn)
      this.record(commandText, prefix, lexicon, this.state.sequence, objectArguments);
    if (fixedSceneStatePhrase && sceneId) {
      this.recordScenePhrase(commandText, sceneId, this.state.sequence);
      const objectFirstPhrase = this.getObjectFirstScenePhrase(commandText, lexicon);
      if (
        objectFirstPhrase &&
        authoredCommandPhrases.some(
          (phrase) =>
            phrase.trim().toLocaleLowerCase().replace(/\s+/g, ' ') ===
            objectFirstPhrase.toLocaleLowerCase().replace(/\s+/g, ' ')
        )
      )
        this.recordScenePhrase(objectFirstPhrase, sceneId, this.state.sequence);
    }
  }

  toJSON(): CommandKnowledgeState {
    return JSON.parse(JSON.stringify(this.state)) as CommandKnowledgeState;
  }

  fromJSON(state: CommandKnowledgeState): void {
    this.state = structuredClone(state);
  }

  reset(): void {
    this.state = { expressions: {}, patterns: {}, sequence: 0, disclosedObjects: {} };
  }

  private hasMatchingIntentAction(
    intent: ParserIntentId,
    actions: ParserToolAction[],
    hasValidatedCustomPhrase: boolean
  ): boolean {
    const matchingTypes: Record<ParserIntentId, ParserToolAction['type'][]> = {
      look: ['lookScene', 'lookTarget', 'lookRelationTarget'],
      examine: ['examineTarget', 'examineRelationTarget'],
      take: ['takeTarget'],
      give: ['giveTarget'],
      put: ['putTarget'],
      open: ['openTarget'],
      close: ['closeTarget'],
      quit: ['quitCurrentView'],
      goTo: ['goToTarget', 'goToSceneById'],
      showInventory: ['showInventory'],
    };
    return (
      actions.some((action) => matchingTypes[intent].includes(action.type)) ||
      hasValidatedCustomPhrase
    );
  }

  private getCustomCommandTemplate(
    input: string,
    phrase: string,
    argumentValues: Record<string, string | null>,
    lexicon: ParserLexiconAsset
  ): { prefix: string; objectArguments: string[] } {
    const objectArguments = Object.values(argumentValues).filter(
      (value): value is string => typeof value === 'string' && !!value.trim()
    );
    const firstArgument = objectArguments
      .map((value) => ({ value, index: this.findPhraseIndex(input, value) }))
      .filter(({ index }) => index >= 0)
      .sort((a, b) => a.index - b.index)[0];
    if (firstArgument) {
      return { prefix: input.slice(0, firstArgument.index).trim(), objectArguments };
    }

    const normalizedPhrase = phrase.trim().replace(/\s+/g, ' ');
    const firstWordEnd = normalizedPhrase.search(/\s/);
    if (firstWordEnd < 0) return { prefix: normalizedPhrase, objectArguments };
    const marker = this.findFirstGrammarMarker(normalizedPhrase, lexicon);
    if (!marker) return { prefix: normalizedPhrase.slice(0, firstWordEnd), objectArguments };
    const beforeMarker = normalizedPhrase.slice(firstWordEnd, marker.start).trim();
    const afterMarker = normalizedPhrase.slice(marker.end).trim();
    if (!beforeMarker) {
      return {
        prefix: normalizedPhrase.slice(0, marker.end),
        objectArguments: afterMarker ? [...objectArguments, afterMarker] : objectArguments,
      };
    }
    return {
      prefix: normalizedPhrase.slice(0, firstWordEnd),
      objectArguments: [...objectArguments, beforeMarker, ...(afterMarker ? [afterMarker] : [])],
    };
  }

  private getStateActionTemplate(
    input: string,
    actions: ParserToolAction[],
    lexicon: ParserLexiconAsset
  ): { prefix: string; objectArguments: string[] } | null {
    const stateActions = actions.filter((action) => action.type === 'setEntityState');
    const objectArguments = stateActions.map((action) => action.entityId).filter(Boolean);
    const objectSpans = objectArguments
      .map((value) => ({ value, index: this.findPhraseIndex(input, value) }))
      .filter(({ index }) => index >= 0)
      .sort((a, b) => a.index - b.index);
    const stateMarkers = stateActions
      .flatMap((action) => {
        const value = typeof action.value === 'string' ? action.value.trim() : '';
        if (!value) return [];
        const index = this.findPhraseIndex(input, value);
        return index < 0 ? [] : [{ value, index, end: index + value.length }];
      })
      .sort((a, b) => a.index - b.index);
    const marker = stateMarkers.find(({ value }) => this.isGrammarMarker(value, lexicon));
    const object = objectSpans[0];
    const prefixEnd =
      object && marker && object.index < marker.index
        ? object.index
        : (marker?.end ?? object?.index ?? -1);
    if (prefixEnd <= 0) return null;
    return { prefix: input.slice(0, prefixEnd).trim(), objectArguments };
  }

  private findPhraseIndex(input: string, phrase: string): number {
    const escaped = phrase
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+');
    if (!escaped) return -1;
    return input.search(new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'iu'));
  }

  private findFirstGrammarMarker(
    input: string,
    lexicon: ParserLexiconAsset
  ): { start: number; end: number } | null {
    const markers = getGrammarParticles(lexicon).sort((a, b) => b.length - a.length);
    let best: { start: number; end: number } | null = null;
    for (const marker of markers) {
      const index = this.findPhraseIndex(input, marker);
      if (index < 0 || (best && index >= best.start)) continue;
      best = { start: index, end: index + marker.length };
    }
    return best;
  }

  private isGrammarMarker(value: string, lexicon: ParserLexiconAsset): boolean {
    return getGrammarParticles(lexicon).some(
      (marker) => marker.toLocaleLowerCase() === value.toLocaleLowerCase()
    );
  }

  private getObjectFirstScenePhrase(input: string, lexicon: ParserLexiconAsset): string | null {
    const marker = this.findFirstGrammarMarker(input, lexicon);
    const firstWordEnd = input.search(/\s/);
    if (!marker || firstWordEnd < 0 || marker.start <= firstWordEnd) return null;
    const beforeMarker = input.slice(firstWordEnd, marker.start).trim();
    const afterMarker = input.slice(marker.end).trim();
    if (beforeMarker || !afterMarker) return null;
    return `${input.slice(0, firstWordEnd)} ${afterMarker} ${input.slice(marker.start, marker.end)}`.trim();
  }

  private getObjectArguments(
    input: string,
    actions: ParserToolAction[],
    envelope: ParserCascadeEnvelope,
    lexicon: ParserLexiconAsset
  ): string[] {
    const values: string[] = [];
    const add = (value: unknown) => {
      if (typeof value === 'string' && value.trim()) values.push(value.trim());
    };
    for (const action of actions) {
      switch (action.type) {
        case 'lookTarget':
        case 'examineTarget':
        case 'openTarget':
        case 'closeTarget':
        case 'goToTarget':
          add(action.target);
          break;
        case 'lookRelationTarget':
        case 'examineRelationTarget':
          add(action.anchor);
          break;
        case 'takeTarget':
          add(action.target);
          add(action.anchor);
          break;
        case 'giveTarget':
        case 'putTarget':
          add(action.item);
          add(action.target);
          break;
        case 'runCustomCommand':
          Object.values(action.arguments || {}).forEach(add);
          break;
      }
    }
    const hasStructuredArguments = values.length > 0;
    const hasConnector = getGrammarParticles(lexicon).some((marker) =>
      new RegExp(`(?:^|\\s)${marker.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}(?:\\s|$)`, 'i').test(
        input
      )
    );
    if (!hasStructuredArguments && !hasConnector) add(envelope.debug.noun);
    if (!hasStructuredArguments) add(envelope.debug.anchor);
    return [...new Set(values)].sort((a, b) => b.length - a.length);
  }

  private generalize(
    remainder: string,
    lexicon: ParserLexiconAsset,
    objectArguments: string[]
  ): string {
    if (!remainder) return '';
    let lowered = remainder
      .toLocaleLowerCase()
      .replace(/[.!?]+$/, '')
      .trim();
    for (const argument of objectArguments) {
      const escaped = argument.toLocaleLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      lowered = lowered.replace(
        new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'giu'),
        ' <object> '
      );
    }
    lowered = lowered.replace(/\s+/g, ' ').trim();
    if (/^around(?:\s|$)/.test(lowered)) return 'around';
    const markers = getGrammarParticles(lexicon).sort((a, b) => b.length - a.length);
    const words = lowered.split(/\s+/);
    const result: string[] = [];
    let segment: string[] = [];
    const flush = () => {
      if (segment.length) result.push('<object>');
      segment = [];
    };
    for (let i = 0; i < words.length; ) {
      const marker = markers.find(
        (item) =>
          words.slice(i, i + item.split(/\s+/).length).join(' ') === item.toLocaleLowerCase()
      );
      if (marker) {
        flush();
        result.push(marker.toLocaleLowerCase());
        i += marker.split(/\s+/).length;
      } else {
        segment.push(words[i++]);
      }
    }
    flush();
    return result.join(' ');
  }

  private record(
    text: string,
    prefix: string,
    lexicon: ParserLexiconAsset,
    lastUsed: number,
    objectArguments: string[]
  ): void {
    const original = text
      .slice(0, prefix.length)
      .trim()
      .replace(/\s+at$/i, '');
    const key = original.toLocaleLowerCase();
    if (!key) return;
    let remainder = text.slice(prefix.length).trim();
    if (/\s+at$/i.test(prefix)) remainder = `at ${remainder}`;
    const pattern = this.generalize(remainder, lexicon, objectArguments);
    const previous = this.state.expressions[key];
    this.state.expressions[key] = {
      count: (previous?.count || 0) + 1,
      lastUsed,
      original: previous?.original || original,
    };
    if (pattern) {
      const patternKey = `${key} ${pattern}`;
      const oldPattern = this.state.patterns[patternKey];
      this.state.patterns[patternKey] = {
        count: (oldPattern?.count || 0) + (oldPattern?.lastUsed === lastUsed ? 0 : 1),
        lastUsed,
      };
    }
  }

  private recordScenePhrase(text: string, sceneId: string, lastUsed: number): void {
    const key = text.trim().toLocaleLowerCase();
    if (!key || !sceneId) return;
    const previous = this.state.patterns[key];
    const scenes = [...new Set([...(previous?.scenes || []), sceneId])].sort();
    this.state.patterns[key] = {
      count: (previous?.count || 0) + (previous?.lastUsed === lastUsed ? 0 : 1),
      lastUsed,
      scenes,
    };
  }
}
