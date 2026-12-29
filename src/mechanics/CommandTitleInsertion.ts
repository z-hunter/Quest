import type { ParserIntentId, ParserLexiconAsset } from './parserLanguage';

type CommandPrefix = { value: string; intent: ParserIntentId; start: number };
type PrefixCandidate = Pick<CommandPrefix, 'value' | 'intent'>;
type Marker = { value: string; start: number; end: number };

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

function isWordCharacter(value: string | undefined): boolean {
  return !!value && /[\p{L}\p{N}_]/u.test(value);
}

function findPrefixes(lexicon: ParserLexiconAsset): PrefixCandidate[] {
  const prefixes = (Object.keys(lexicon.stage1Aliases || {}) as ParserIntentId[]).flatMap(
    (intent) =>
      [
        ...(lexicon.normalizationPrefixes?.[intent] || []),
        ...(lexicon.stage1Aliases?.[intent] || []),
      ]
        .filter(Boolean)
        .map((value) => ({ value, intent }))
  );
  return prefixes.sort((a, b) => b.value.length - a.value.length);
}

function findLeadingPrefix(input: string, lexicon: ParserLexiconAsset): CommandPrefix | null {
  const leadingSpace = input.length - input.trimStart().length;
  const trimmed = input.slice(leadingSpace);
  const lower = trimmed.toLocaleLowerCase();
  const polite = [...(lexicon.politePrefixes || [])]
    .sort((a, b) => b.length - a.length)
    .find(
      (value) =>
        lower === value.toLocaleLowerCase() || lower.startsWith(`${value.toLocaleLowerCase()} `)
    );
  const commandStart = polite
    ? leadingSpace +
      polite.length +
      input.slice(leadingSpace + polite.length).length -
      input.slice(leadingSpace + polite.length).trimStart().length
    : leadingSpace;
  const commandText = input.slice(commandStart).toLocaleLowerCase();
  const found = findPrefixes(lexicon).find(({ value }) => {
    const phrase = value.toLocaleLowerCase();
    return commandText === phrase || commandText.startsWith(`${phrase} `);
  });
  return found ? { ...found, start: commandStart } : null;
}

function findMarkers(
  input: string,
  from: number,
  lexicon: ParserLexiconAsset,
  intent?: ParserIntentId
): Marker[] {
  const markers = new Set(
    [
      ...Object.values(lexicon.relationMarkers || {})
        .flat()
        .filter(Boolean),
      'at',
      'to',
      'with',
      'from',
      ...(intent === 'look' ? lexicon.lookSceneWords || [] : []),
    ]
      .map(normalized)
      .filter(Boolean)
  );
  const found: Marker[] = [];
  const lower = input.toLocaleLowerCase();
  for (const value of markers) {
    let offset = from;
    while (offset < input.length) {
      const index = lower.indexOf(value, offset);
      if (index < 0) break;
      const end = index + value.length;
      if (!isWordCharacter(lower[index - 1]) && !isWordCharacter(lower[end])) {
        found.push({ value, start: index, end });
      }
      offset = end;
    }
  }
  return found.sort((a, b) => a.start - b.start || b.value.length - a.value.length);
}

function slotRange(
  input: string,
  caret: number,
  verbEnd: number,
  markers: Marker[]
): { start: number; end: number; marker?: Marker } {
  const containing = markers.find((marker) => marker.start < caret && caret < marker.end);
  const priorMarkers = markers.filter((marker) => marker.end <= caret);
  const prior = priorMarkers[priorMarkers.length - 1];
  const marker = containing || prior;
  const next = markers.find((item) => item.start >= (containing?.end ?? caret) && item !== marker);
  const start = marker?.end ?? verbEnd;
  const end = next?.start ?? input.length;
  const segment = input.slice(start, end);
  const first = segment.search(/\S/);
  if (first < 0)
    return {
      start: Math.max(start, Math.min(caret, end)),
      end: Math.max(start, Math.min(caret, end)),
      marker,
    };
  let last = segment.length;
  while (last > first && /\s/.test(segment[last - 1])) last--;
  return { start: start + first, end: start + last, marker };
}

export function insertCommandTitle(
  input: string,
  start: number,
  end: number,
  title: string,
  lexicon: ParserLexiconAsset
): { value: string; caret: number } {
  const resolvedTitle = title.trim();
  if (!resolvedTitle) return { value: input, caret: Math.max(0, Math.min(input.length, start)) };
  const selectionStart = Math.max(0, Math.min(input.length, start));
  const selectionEnd = Math.max(selectionStart, Math.min(input.length, end));
  const prefix = findLeadingPrefix(input, lexicon);
  const leadingSpace = input.length - input.trimStart().length;
  const polite = [...(lexicon.politePrefixes || [])]
    .sort((a, b) => b.length - a.length)
    .find((value) =>
      input.slice(leadingSpace).toLocaleLowerCase().startsWith(`${value.toLocaleLowerCase()} `)
    );
  const politeTail = polite ? input.slice(leadingSpace + polite.length) : '';
  const commandStart =
    prefix?.start ??
    (polite
      ? leadingSpace + polite.length + politeTail.length - politeTail.trimStart().length
      : leadingSpace);
  const firstWord = input.slice(commandStart).split(/\s+/)[0]?.toLocaleLowerCase() || '';
  const intent = prefix?.intent;
  const verbEnd = prefix
    ? prefix.start + prefix.value.length
    : Math.min(input.length, commandStart + firstWord.length);
  const markers = findMarkers(input, verbEnd, lexicon, intent);
  const inferredRange = slotRange(input, selectionStart, verbEnd, markers);
  let range =
    selectionEnd > selectionStart
      ? { start: selectionStart, end: selectionEnd, marker: inferredRange.marker }
      : inferredRange;

  if (selectionEnd > selectionStart) {
    const beforeSelection = input.slice(0, selectionStart);
    const article = [...(lexicon.articles || [])]
      .sort((a, b) => b.length - a.length)
      .find((value) =>
        beforeSelection.toLocaleLowerCase().endsWith(`${value.toLocaleLowerCase()} `)
      );
    if (article && selectionStart > verbEnd)
      range = { ...range, start: selectionStart - article.length - 1 };
  }

  let insert = resolvedTitle;
  if (intent === 'look') {
    const hasModifier = (!!prefix && /\s(?:at)$/i.test(prefix.value)) || !!range.marker;
    if (!hasModifier) insert = `AT ${insert}`;
  }

  const before = input.slice(0, range.start);
  const after = input.slice(range.end);
  if (before && !/\s$/.test(before)) insert = ` ${insert}`;
  if (after && !/^\s/.test(after)) insert = `${insert} `;
  const value = `${before}${insert}${after}`;
  return { value, caret: before.length + insert.trimEnd().length };
}
