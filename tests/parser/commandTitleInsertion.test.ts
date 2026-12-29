import { describe, expect, it } from 'vitest';
import lexiconAsset from '../../public/text/system/parser-lexicon.json';
import { insertCommandTitle } from '../../src/mechanics/CommandTitleInsertion';
import type { ParserLexiconAsset } from '../../src/mechanics/parserLanguage';

const lexicon = lexiconAsset as ParserLexiconAsset;

function insert(input: string, cursor: number, title = 'the door') {
  return insertCommandTitle(input, cursor, cursor, title, lexicon);
}

describe('insertCommandTitle', () => {
  it.each([
    ['', 'the door'],
    ['LOOK', 'LOOK AT the door'],
    ['LOOK ', 'LOOK AT the door'],
    ['LOOK AT', 'LOOK AT the door'],
    ['LOOK AT ', 'LOOK AT the door'],
    ['LOOK UNDER', 'LOOK UNDER the door'],
    ['LOOK BEHIND', 'LOOK BEHIND the door'],
    ['OPEN', 'OPEN the door'],
    ['OPEN do', 'OPEN the door'],
    ['OPEN the do', 'OPEN the door'],
    ['EXAMINE', 'EXAMINE the door'],
    ['GO TO', 'GO TO the door'],
    ['USE the key ON', 'USE the key ON the door'],
  ])('inserts into %j as %j', (input, expected) => {
    const result = insert(input, input.length);
    expect(result.value).toBe(expected);
    expect(result.caret).toBe(expected.length);
  });

  it('replaces the full existing multiword reference under the caret', () => {
    const input = 'OPEN the old wooden door';
    const result = insert(input, input.indexOf('wooden') + 2, 'the brass door');
    expect(result.value).toBe('OPEN the brass door');
    expect(result.caret).toBe('OPEN the brass door'.length);
  });

  it('replaces only the current argument and preserves a later argument', () => {
    const input = 'USE the key ON old door WITH the lock';
    const result = insert(input, input.indexOf('old') + 1, 'the iron door');
    expect(result.value).toBe('USE the key ON the iron door WITH the lock');
    expect(result.caret).toBe('USE the key ON the iron door'.length);
  });

  it('does not duplicate an article or a look modifier', () => {
    expect(insert('OPEN a door', 'OPEN a '.length).value).toBe('OPEN the door');
    expect(insert('LOOK AT door', 'LOOK AT '.length).value).toBe('LOOK AT the door');
    expect(insert('LOOK AROUND', 'LOOK AROUND'.length).value).toBe('LOOK AROUND the door');
  });

  it('handles a selected partial reference and keeps text after the selection', () => {
    const input = 'OPEN the do tomorrow';
    const start = input.indexOf('do');
    const result = insertCommandTitle(input, start, start + 2, 'the door', lexicon);
    expect(result.value).toBe('OPEN the door tomorrow');
    expect(result.caret).toBe('OPEN the door'.length);
  });

  it('recognizes lexicon polite prefixes and leading whitespace', () => {
    const result = insert('  please look at ', '  please look at '.length);
    expect(result.value).toBe('  please look at the door');
    expect(result.caret).toBe(result.value.length);
  });

  it('does not add a trailing space and places the caret before preserved suffix spacing', () => {
    const input = 'USE key ON door  WITH lock';
    const result = insert(input, input.indexOf('door') + 2, 'the door');
    expect(result.value).toBe('USE key ON the door  WITH lock');
    expect(result.caret).toBe('USE key ON the door'.length);
  });
});
