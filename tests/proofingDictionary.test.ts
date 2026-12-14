import { describe, expect, it } from 'vitest';
import {
  DICTIONARY_FILE_KIND,
  MAX_DICTIONARY_FILE_BYTES,
  MAX_DICTIONARY_WORDS,
  MAX_SUGGESTION_DISTANCE,
  MAX_SUGGESTIONS,
  normalizeDictionaryWords,
  parseDictionary,
  serializeDictionary,
  suggestCorrections,
  withDictionaryWord,
  withoutDictionaryWord,
} from '../src/core/proofing/dictionary';

const file = (words: string[]) =>
  JSON.stringify({ kind: DICTIONARY_FILE_KIND, version: 1, words });

describe('The words of the dictionary', () => {
  it('keep the shape the writer gave them', () => {
    expect(normalizeDictionaryWords(['  Zebra ', 'zebra', 42, null, '', 'apple']))
      .toEqual(['zebra', 'apple']);
  });

  it('stop at the limit of the list', () => {
    const many = Array.from({ length: MAX_DICTIONARY_WORDS + 5 }, (_, i) => `w${i}`);
    expect(normalizeDictionaryWords(many)).toHaveLength(MAX_DICTIONARY_WORDS);
    expect(normalizeDictionaryWords('no list')).toEqual([]);
  });

  it('cap the length of one word', () => {
    const long = 'x'.repeat(200);
    expect(normalizeDictionaryWords([long])[0]).toHaveLength(120);
  });
});

describe('Adding and removing words', () => {
  it('add a word once, in its clean shape', () => {
    const words = withDictionaryWord(['old'], '  New ');
    expect(words).toEqual(['old', 'new']);
    expect(withDictionaryWord(words, 'new')).toBe(words);
    expect(withDictionaryWord(words, '   ')).toBe(words);
  });

  it('drop a word and leave a unknown word alone', () => {
    expect(withoutDictionaryWord(['a', 'b'], 'b')).toEqual(['a']);
    expect(withoutDictionaryWord(['a'], 'zzz')).toEqual(['a']);
  });

  it('keep the list inside its limit', () => {
    let words: string[] = [];
    for (let i = 0; i < MAX_DICTIONARY_WORDS + 1; i += 1) {
      words = withDictionaryWord(words, `w${i}`);
    }
    expect(words).toHaveLength(MAX_DICTIONARY_WORDS);
    expect(words[0]).toBe('w1');
  });
});

describe('The dictionary file', () => {
  it('writes sorted words and fixed fields', () => {
    expect(JSON.parse(serializeDictionary(['b', 'a']))).toEqual({
      kind: DICTIONARY_FILE_KIND,
      version: 1,
      words: ['a', 'b'],
    });
    expect(serializeDictionary(['b', 'a'])).toBe(serializeDictionary(['a', 'b']));
  });

  it('reads back the words it wrote', () => {
    const words = ['kayak', ' fjord ', 'svalbard'];
    expect(parseDictionary(serializeDictionary(words))).toEqual([
      'fjord',
      'kayak',
      'svalbard',
    ]);
  });

  it('refuses anything that is not an OpenWrite dictionary', () => {
    expect(() => parseDictionary('not json')).toThrow('dictionaryInvalid');
    expect(() => parseDictionary('{"kind":"other","version":1,"words":[]}')).toThrow(
      'dictionaryInvalid',
    );
    expect(() => parseDictionary(file(['x']).replace('"version":1', '"version":2'))).toThrow(
      'dictionaryInvalid',
    );
    expect(() => parseDictionary(file(['x']).replace('"words"', '"terms"'))).toThrow(
      'dictionaryInvalid',
    );
  });

  it('refuses a file that is too big before reading it', () => {
    const huge = ' '.repeat(MAX_DICTIONARY_FILE_BYTES + 1);
    expect(() => parseDictionary(huge)).toThrow('dictionaryTooLarge');
  });
});

describe('Suggesting corrections from the dictionary', () => {
  const words = ['hello', 'help', 'hell', 'heap', 'world', 'Helo', 'zebra'];

  it('name the near words, nearest first', () => {
    expect(suggestCorrections(words, 'helo')).toEqual(['hell', 'hello', 'help', 'heap']);
  });

  it('leave the word itself out, whatever its case', () => {
    expect(suggestCorrections(words, 'Hello')).not.toContain('hello');
    expect(suggestCorrections(words, 'hello')).not.toContain('hello');
  });

  it('stop at the distance a suggestion may carry', () => {
    expect(suggestCorrections(words, 'xylophone', 1)).toEqual([]);
    expect(suggestCorrections(words, 'heaps')).toEqual(['heap', 'help']);
    expect(MAX_SUGGESTION_DISTANCE).toBe(2);
  });

  it('cap the list of suggestions', () => {
    const many = Array.from({ length: 20 }, (_, i) => `word${i}`);
    const suggested = suggestCorrections(many, 'word0x');
    expect(suggested).toHaveLength(MAX_SUGGESTIONS);
    expect(MAX_SUGGESTIONS).toBe(5);
  });

  it('order equally far words by their spelling', () => {
    expect(suggestCorrections(['cat', 'bat', 'cot'], 'cut')).toEqual(['cat', 'cot', 'bat']);
  });

  it('come back empty without a word or a distance', () => {
    expect(suggestCorrections(words, '   ')).toEqual([]);
    expect(suggestCorrections([], 'helo')).toEqual([]);
    expect(suggestCorrections(words, 'helo', 0)).toEqual([]);
    expect(suggestCorrections(words, 'helo', -1)).toEqual([]);
  });
});
