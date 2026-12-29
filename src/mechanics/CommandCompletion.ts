import type { CommandKnowledgeState } from './CommandKnowledge';
import { getGrammarParticles } from './CommandKnowledge';
import type { ParserLexiconAsset } from './parserLanguage';

export type CommandCompletionCandidate = {
  text: string;
  kind: 'expression' | 'grammar' | 'object';
  count: number;
  lastUsed: number;
  score?: number;
  objectTitle?: string;
};

export type CommandCompletions = {
  start: number;
  end: number;
  footer?: boolean;
  candidates: CommandCompletionCandidate[];
};

const norm = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
const hasPrefix = (value: string, prefix: string) => norm(value).startsWith(norm(prefix));
const MAX_CANDIDATES = 10;

function editDistance(left: string, right: string): number {
  const rows = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1));
  for (let i = 0; i <= left.length; i++) rows[i][0] = i;
  for (let j = 0; j <= right.length; j++) rows[0][j] = j;
  for (let i = 1; i <= left.length; i++) {
    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + cost);
      }
    }
  }
  return rows[left.length][right.length];
}

function matchQuality(fragment: string, candidate: string, articles: readonly string[]): number {
  const query = norm(fragment);
  if (!query) return 1;
  const words = norm(candidate)
    .split(' ')
    .filter((word, index) => !(index === 0 && articles.includes(word)));
  const whole = words.join(' ');
  if (whole === query) return 1;
  if (whole.startsWith(query)) return 0.98;
  if (words.some((word) => word.startsWith(query))) return 0.94;
  if (query.length >= 3 && words.some((word) => word.includes(query))) return 0.88;
  if (query.length < 3 || query.length > 32) return 0;
  const threshold = query.length <= 4 ? 1 : 2;
  let distance = Number.POSITIVE_INFINITY;
  for (const word of words) {
    for (
      let length = Math.max(3, query.length - 1);
      length <= Math.min(word.length, query.length + 1);
      length++
    ) {
      distance = Math.min(distance, editDistance(query, word.slice(0, length)));
    }
  }
  return distance <= threshold ? 0.72 - (distance - 1) * 0.12 : 0;
}

function currentRange(input: string, selectionStart: number, selectionEnd: number) {
  const start = Math.max(0, Math.min(input.length, selectionStart));
  const end = Math.max(start, Math.min(input.length, selectionEnd));
  if (start !== end) return { start, end, fragment: input.slice(start, end).trim() };
  let tokenStart = start;
  let tokenEnd = end;
  while (tokenStart > 0 && !/\s/.test(input[tokenStart - 1])) tokenStart--;
  while (tokenEnd < input.length && !/\s/.test(input[tokenEnd])) tokenEnd++;
  return { start: tokenStart, end: tokenEnd, fragment: input.slice(tokenStart, start) };
}

function add(
  result: Map<string, CommandCompletionCandidate>,
  text: string,
  kind: CommandCompletionCandidate['kind'],
  count = 0,
  lastUsed = 0,
  score = 1,
  objectTitle?: string
) {
  const key = norm(text);
  const previous = result.get(key);
  if (!previous || score > (previous.score || 0))
    result.set(key, {
      text,
      kind,
      count,
      lastUsed,
      score,
      ...(objectTitle ? { objectTitle } : {}),
    });
}

function rankCandidates(candidates: CommandCompletionCandidate[]): CommandCompletionCandidate[] {
  const maxCount = Math.max(1, ...candidates.map(({ count }) => count));
  const maxRecency = Math.max(1, ...candidates.map(({ lastUsed }) => lastUsed));
  return candidates
    .map((candidate) => {
      const quality = candidate.score ?? 1;
      const frequency = Math.log1p(candidate.count) / Math.log1p(maxCount);
      const recency = candidate.lastUsed / maxRecency;
      const context = candidate.kind === 'grammar' ? 1 : candidate.kind === 'object' ? 0.9 : 0.85;
      return {
        ...candidate,
        score: 0.7 * quality + 0.15 * frequency + 0.1 * recency + 0.05 * context,
        quality,
      };
    })
    .sort(
      (a, b) =>
        b.quality - a.quality ||
        b.score - a.score ||
        a.text.toLocaleLowerCase().localeCompare(b.text.toLocaleLowerCase()) ||
        a.kind.localeCompare(b.kind)
    )
    .slice(0, MAX_CANDIDATES)
    .map(({ quality: _quality, ...candidate }) => candidate);
}

export function getCommandCompletions(
  input: string,
  selectionStart: number,
  selectionEnd: number,
  knowledge: CommandKnowledgeState,
  lexicon: ParserLexiconAsset,
  titles: readonly string[],
  sceneId?: string
): CommandCompletions {
  const range = currentRange(input, selectionStart, selectionEnd);
  const start = range.start;
  const end = range.end;
  const fragment = norm(range.fragment);
  const articles = (lexicon.articles || []).map(norm);
  const before = input.slice(0, start);
  const beforeNorm = norm(before);
  const result = new Map<string, CommandCompletionCandidate>();
  const expressions = Object.entries(knowledge.expressions || {}).map(([key, stat]) => ({
    text: stat.original || key,
    count: stat.count || 0,
    lastUsed: stat.lastUsed || 0,
    fixedScenePhrase: false,
  }));
  const visiblePatterns = Object.entries(knowledge.patterns || {}).filter(
    ([, stat]) => !stat.scenes || (!!sceneId && stat.scenes.includes(sceneId))
  );
  const learnedPhrases = [
    ...expressions,
    ...visiblePatterns
      .filter(([pattern, stat]) => !pattern.includes('<object>') && (!stat.scenes || !!beforeNorm))
      .map(([text, stat]) => ({
        text,
        count: stat.count || 0,
        lastUsed: stat.lastUsed || 0,
        fixedScenePhrase: !!stat.scenes,
      })),
  ];

  const beforeWords = beforeNorm ? beforeNorm.split(' ') : [];
  const particles = new Set(getGrammarParticles(lexicon).map(norm));
  for (const expression of learnedPhrases) {
    const words = norm(expression.text).split(' ');
    const position = beforeWords.length;
    if (position >= words.length) continue;
    const exact = beforeWords.every((word, index) => words[index] === word);
    if (
      !exact &&
      (!fragment ||
        !beforeWords.every(
          (word, index) =>
            words[index] === word || (word.length >= 3 && editDistance(word, words[index]) <= 1)
        ))
    )
      continue;
    let endWord = position + 1;
    // A fixed scene command may name a subject without a corresponding scene object.
    if (expression.fixedScenePhrase && !particles.has(words[position])) {
      while (endWord < words.length && !particles.has(words[endWord])) endWord++;
    }
    const token = words.slice(position, endWord).join(' ');
    const quality = matchQuality(fragment, token, articles);
    if (quality) {
      add(
        result,
        token.toLocaleUpperCase(),
        'expression',
        expression.count,
        expression.lastUsed,
        exact ? quality : quality * 0.9
      );
    }
  }

  const patterns = visiblePatterns
    .filter(([pattern]) => pattern.includes('<object>'))
    .map(([pattern, stat]) => ({
      parts: pattern.split('<object>'),
      count: stat.count || 0,
      lastUsed: stat.lastUsed || 0,
    }));
  const phrases = [
    ...expressions,
    ...patterns.map(({ parts, count, lastUsed }) => ({ text: parts[0].trim(), count, lastUsed })),
  ].filter(({ text }) => !!norm(text));
  const command = phrases
    .filter(({ text }) => beforeNorm === norm(text) || beforeNorm.startsWith(`${norm(text)} `))
    .sort((a, b) => b.text.length - a.text.length)[0];

  let commandText = command?.text || '';
  let remainder = command ? beforeNorm.slice(norm(command.text).length) : '';
  if (!command && beforeNorm && before.trimEnd() !== before) {
    commandText = beforeNorm.split(' ')[0];
    remainder = beforeNorm.slice(commandText.length);
  }

  if (!commandText) {
    return { start, end, candidates: rankCandidates([...result.values()]) };
  }

  const matchingPatterns = patterns.filter(({ parts }) => {
    const first = norm(parts[0]);
    const commandNorm = norm(commandText);
    return first === commandNorm || first.startsWith(`${commandNorm} `);
  });
  const learnedLook = expressions.some(({ text }) => norm(text) === 'look');
  const markers = new Map<string, { text: string; count: number; lastUsed: number }>();
  const prefixMarkers = new Map<string, { text: string; count: number; lastUsed: number }>();
  const postObjectMarkers = new Map<string, { text: string; count: number; lastUsed: number }>();
  for (const pattern of matchingPatterns) {
    const first = norm(pattern.parts[0]);
    const commandNorm = norm(commandText);
    const firstMarker = first.startsWith(`${commandNorm} `)
      ? first.slice(commandNorm.length + 1).split(' ')[0]
      : '';
    const afterObject = norm(pattern.parts[1] || '').split(' ')[0];
    if (firstMarker) {
      const marker = { text: firstMarker, count: pattern.count, lastUsed: pattern.lastUsed };
      markers.set(firstMarker, marker);
      prefixMarkers.set(firstMarker, marker);
    }
    if (afterObject) {
      const marker = { text: afterObject, count: pattern.count, lastUsed: pattern.lastUsed };
      markers.set(afterObject, marker);
      postObjectMarkers.set(afterObject, marker);
    }
  }
  if (norm(commandText) === 'look' && learnedLook) {
    for (const marker of ['AT', ...Object.values(lexicon.relationMarkers || {}).flat()]) {
      const key = norm(marker);
      if (key) markers.set(key, { text: key, count: 0, lastUsed: 0 });
    }
  }

  const remainderNorm = norm(remainder);
  const afterFirstObject = !!remainderNorm && !articles.includes(remainderNorm);
  const relationBefore = [...markers.values()]
    .filter(
      ({ text }) =>
        remainderNorm === text ||
        remainderNorm.startsWith(`${text} `) ||
        remainderNorm.includes(` ${text} `) ||
        remainderNorm.endsWith(` ${text}`)
    )
    .sort((a, b) => b.text.length - a.text.length)[0];
  const markerMatches = [...markers.values()]
    .map((marker) => ({ ...marker, quality: matchQuality(fragment, marker.text, articles) }))
    .filter(({ quality }) => !!fragment && quality > 0);
  const prefixMarkerMatches = [...prefixMarkers.values()].filter(
    ({ text }) => !fragment || hasPrefix(text, fragment)
  );

  if (afterFirstObject && !relationBefore && postObjectMarkers.size > 0) {
    const connectors = fragment ? markerMatches : [...postObjectMarkers.values()];
    for (const marker of connectors) {
      const quality =
        'quality' in marker && typeof marker.quality === 'number' ? marker.quality : 1;
      add(
        result,
        marker.text.toLocaleUpperCase(),
        'grammar',
        marker.count,
        marker.lastUsed,
        quality
      );
    }
  }
  if (norm(commandText) === 'look' && learnedLook && !afterFirstObject) {
    const candidates = markerMatches.length ? markerMatches : fragment ? [] : markers.values();
    for (const marker of candidates) {
      add(
        result,
        marker.text.toLocaleUpperCase(),
        'grammar',
        marker.count,
        marker.lastUsed,
        'quality' in marker ? marker.quality : 1
      );
    }
  }
  if (!afterFirstObject) {
    for (const marker of prefixMarkerMatches)
      add(result, marker.text.toLocaleUpperCase(), 'grammar', marker.count, marker.lastUsed);
  }

  const relationTerminatesPattern =
    !!relationBefore &&
    matchingPatterns.some(
      ({ parts }) => parts.length === 2 && norm(parts[1] || '') === relationBefore.text
    );
  const objectSlot =
    !relationTerminatesPattern &&
    (!afterFirstObject || !!relationBefore || !postObjectMarkers.size);
  if (objectSlot) {
    const lookBare = norm(commandText) === 'look' && !remainderNorm;
    const directObject =
      lookBare &&
      fragment &&
      titles.some((title) => matchQuality(fragment, title, articles) >= 0.94);
    if (directObject) result.clear();
    const relationIndex = relationBefore
      ? remainderNorm === relationBefore.text || remainderNorm.startsWith(`${relationBefore.text} `)
        ? 0
        : remainderNorm.indexOf(` ${relationBefore.text}`) + 1
      : -1;
    const objectPrefix =
      relationBefore && relationIndex >= 0
        ? remainderNorm.slice(relationIndex + relationBefore.text.length).trim()
        : remainderNorm;
    const objectPrefixWords = objectPrefix.split(' ').filter(Boolean);
    const objectPrefixBody =
      objectPrefixWords.length && articles.includes(objectPrefixWords[0])
        ? objectPrefixWords.slice(1)
        : objectPrefixWords;
    const completedName = objectPrefixBody.join(' ');
    const exactToken = fragment && result.has(fragment);
    const beforeHasArticle = articles.some((article) =>
      new RegExp(`(?:^|\\s)${article.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+$`, 'i').test(
        before
      )
    );
    for (const title of titles) {
      const titleNorm = norm(title);
      if (!titleNorm) continue;
      const titleWords = title.trim().split(/\s+/);
      const titleArticle = articles.includes(norm(titleWords[0])) ? titleWords[0] : '';
      const titleBodyWords = titleArticle ? titleWords.slice(1) : titleWords;
      const prefixMatches = objectPrefixBody.every(
        (word, index) => norm(titleBodyWords[index] || '') === word
      );
      if (completedName && !prefixMatches) continue;
      const titleRemainder = prefixMatches
        ? titleBodyWords.slice(objectPrefixBody.length).join(' ')
        : '';
      if (completedName && !titleRemainder) continue;
      if (exactToken && norm(titleRemainder) !== fragment) continue;
      const quality = matchQuality(fragment, titleRemainder || title, articles);
      if (fragment && !quality) continue;
      const text =
        prefixMatches && objectPrefixBody.length > 0
          ? titleRemainder
          : beforeHasArticle && titleArticle
            ? titleBodyWords.join(' ')
            : title;
      if (!text) continue;
      add(result, text, 'object', 0, 0, quality, title);
    }
  }

  return { start, end, candidates: rankCandidates([...result.values()]) };
}
