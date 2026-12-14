/**
 * The dictionary tier of the proofing: the engine behind the dynamic import,
 * the findings it adds to the curated rules, and the pinned dictionaries.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import nspell from 'nspell';
import { buildSpellEngine, engineIssues, suggestionChips } from '../src/core/proofing/engine';
import type { SpellEngine } from '../src/core/proofing/engine';
import type { ProofIssue, ProofRun } from '../src/core/proofing/types';

/** A dictionary tier that answers from tables, for the rule tests. */
const stub = (
  known: string[],
  suggestions: Record<string, string[]> = {},
): SpellEngine => ({
  correct: (word) => known.includes(word) || known.includes(word.toLowerCase()),
  suggest: (word) => suggestions[word.toLowerCase()] ?? [],
});

/** A run that carries the given words at their document positions. */
const run = (words: Array<[string, number]>): ProofRun => ({
  text: 'x',
  positions: [],
  tokens: words.map(([text, from]) => ({
    text,
    from,
    to: from + text.length,
    offset: 0,
  })),
});

describe('The nspell engine', () => {
  const aff = 'SET UTF-8\n';
  const dic = '2\nhello\nworld\n';

  it('knows the words of its dictionary', () => {
    const engine = buildSpellEngine(nspell, aff, dic);
    expect(engine).not.toBeNull();
    expect(engine!.correct('hello')).toBe(true);
    expect(engine!.correct('Hello')).toBe(true);
    expect(engine!.correct('helo')).toBe(false);
  });

  it('names the words near a misspelling', () => {
    const engine = buildSpellEngine(nspell, aff, dic);
    expect(engine).not.toBeNull();
    expect(Array.isArray(engine!.suggest('helo'))).toBe(true);
  });
});

describe('The findings of the dictionary tier', () => {
  it('loads nspell behind a dynamic import()', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../src/core/proofing/engine.ts', import.meta.url)),
      'utf8',
    );
    expect(source).toContain("await import('nspell')");
    expect(source).not.toMatch(/from 'nspell'/);
  });

  it('report the words the dictionaries do not know, with their suggestions', () => {
    const engine = stub(['hello', 'world'], { helo: ['hello', 'hell', 'help', 'heap'] });
    const issues = engineIssues([run([['helo', 0], ['world', 5]])], { engine, leftAlone: new Set(), covered: [] });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      kind: 'misspelling',
      from: 0,
      to: 4,
      text: 'helo',
      replacement: 'hello',
      key: 'helo',
    });
    expect(issues[0]!.suggestions).toHaveLength(3);
  });

  it('leave the words the writer owns, acronyms and short tokens alone', () => {
    const engine = stub(['Hello']);
    const issues = engineIssues(
      [run([['helo', 0], ['NASA', 5], ['a', 10], ['h4x', 12], ['Hello', 16]])],
      { engine, leftAlone: new Set(['helo']), covered: [] },
    );
    expect(issues).toHaveLength(0);
  });

  it('leave the stretches the curated rules already marked alone', () => {
    const engine = stub([]);
    const covered: ProofIssue[] = [{ kind: 'phrase', from: 0, to: 6, text: 'must of', replacement: 'must have', key: 'must of' }];
    const issues = engineIssues([run([['helo', 0]])], { engine, leftAlone: new Set(), covered });
    expect(issues).toHaveLength(0);
  });

  it('leave the words that are spelled right, whatever their case', () => {
    const engine = stub(['world']);
    const issues = engineIssues([run([['world', 0], ['World', 6]])], {
      engine,
      leftAlone: new Set(),
      covered: [],
    });
    expect(issues).toHaveLength(0);
  });

  it('come in document order and stop at the list limit', () => {
    const engine = stub([]);
    const words: Array<[string, number]> = [];
    for (let i = 0; i < 450; i += 1) {
      words.push([`zzqvxe${'abcdefghij'[i % 10]}`, i * 10]);
    }
    const issues = engineIssues([run(words)], { engine, leftAlone: new Set(), covered: [] });
    expect(issues).toHaveLength(400);
    const sorted = [...issues].sort((a, b) => a.from - b.from);
    expect(issues).toEqual(sorted);
  });
});

describe('The chips of the panel', () => {
  // The panel renders the chip group by exactly one condition — the length
  // of `suggestionChips(issue)`. The panel itself needs a live editor and a
  // DOM (its popover portals into the body), so the condition is tested
  // where it lives instead of in static markup.

  it('name the spellings of the dictionary tier, and only the writable ones', () => {
    const engine = stub([], { helo: ['hello', 'hell', 'help'] });
    const [issue] = engineIssues([run([['helo', 0]])], {
      engine,
      leftAlone: new Set(),
      covered: [],
    });
    expect(issue!.suggestions).toEqual(['hello', 'hell', 'help']);
    expect(suggestionChips(issue!)).toEqual(['hello', 'hell', 'help']);
    // A spelling that is empty or writes the word of the document would
    // change nothing — under tracking it would still record a deletion and
    // an insertion — and a doubled spelling is one chip, not two.
    expect(suggestionChips({ ...issue!, suggestions: ['', 'helo', 'hell', 'hell'] })).toEqual([
      'hell',
    ]);
  });

  it('offer nothing on a word the writer ignored or owns', () => {
    // The panel hands the ignored words and the personal dictionary to the
    // tier as one list; a word of either never becomes a finding, so it can
    // never carry a chip.
    const engine = stub([], { helo: ['hello'], wrld: ['world'] });
    const issues = engineIssues([run([['helo', 0], ['wrld', 5]])], {
      engine,
      leftAlone: new Set(['helo', 'wrld']),
      covered: [],
    });
    expect(issues).toEqual([]);
  });
});

describe('The pinned dictionaries', () => {
  const pinsPath = fileURLToPath(new URL('../scripts/dict-pins.json', import.meta.url));
  const root = resolve(dirname(pinsPath), '..');

  it('pin every file of both languages by its SHA-256 hash', () => {
    const pins = JSON.parse(readFileSync(pinsPath, 'utf8')) as {
      dictionaries: { language: string; files: { name: string; sha256: string }[] }[];
    };
    for (const lang of ['en', 'de']) {
      const dictionary = pins.dictionaries.find((source) => source.language === lang);
      for (const suffix of ['aff', 'dic']) {
        expect(dictionary?.files.find((file) => file.name === `${lang}.${suffix}`)?.sha256)
          .toMatch(/^[0-9a-f]{64}$/);
      }
    }
  });

  // The build fetches the files. Until it ran there is nothing to compare:
  // the test is skipped and says so, instead of passing over no file at all.
  const fetched = (
    JSON.parse(readFileSync(pinsPath, 'utf8')) as {
      dictionaries: { files: { name: string }[] }[];
    }
  ).dictionaries.every(({ files }) =>
    files.every(({ name }) => existsSync(resolve(root, 'public/dicts', name))),
  );

  it.skipIf(!fetched)('match the files the build fetches', () => {
    const pins = JSON.parse(readFileSync(pinsPath, 'utf8')) as {
      dictionaries: { files: { name: string; sha256: string }[] }[];
    };
    for (const { files } of pins.dictionaries) {
      for (const { name, sha256 } of files) {
        const file = resolve(root, 'public/dicts', name);
        expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(sha256);
      }
    }
  });
});
