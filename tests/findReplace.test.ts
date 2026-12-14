import { describe, expect, it } from 'vitest';
import { Schema } from '@tiptap/pm/model';
import {
  clampMatchIndex,
  findMatchesInDoc,
  replaceAllMatches,
  replaceSingleMatch,
  wrapMatchIndex,
  type ReplaceableTransaction,
  type SearchableDoc,
} from '../src/core/findReplace';

const testSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', toDOM: () => ['p', 0] },
    text: { group: 'inline' },
  },
  marks: {
    bold: { toDOM: () => ['strong', 0] },
    italic: { toDOM: () => ['em', 0] },
    link: { attrs: { href: { default: '' } }, toDOM: () => ['a', 0] },
  },
});

/** A document whose paragraph mixes plain, bold, italic and linked text. */
function makeMarkedDoc() {
  return testSchema.node('doc', null, [
    testSchema.node('paragraph', null, [
      testSchema.text('the ', []),
      testSchema.text('bo', [testSchema.marks.bold.create()]),
      testSchema.text('ld', [testSchema.marks.italic.create()]),
      testSchema.text(' word', []),
    ]),
    testSchema.node('paragraph', null, [
      testSchema.text('a linked ', []),
      testSchema.text('match', [testSchema.marks.link.create({ href: 'https://example.org' })]),
    ]),
  ]);
}

function makeMockDoc(texts: string[]): SearchableDoc {
  return {
    descendants(cb) {
      let pos = 1;
      for (const text of texts) {
        cb({ isText: true, text }, pos);
        pos += text.length + 2;
      }
    },
  };
}

function makeBufferTransaction(initial: string) {
  let content = initial;
  const calls: Array<{ text: string; from: number; to?: number }> = [];
  const tr: ReplaceableTransaction = {
    insertText(text, from, to = from) {
      calls.push({ text, from, to });
      content = content.slice(0, from) + text + content.slice(to);
      return tr;
    },
  };
  return {
    tr,
    calls,
    getContent: () => content,
  };
}

describe('Find & Replace core engine', () => {
  it('supports case-insensitive and case-sensitive search across text nodes', () => {
    const doc = makeMockDoc(['OpenWrite writes open documents cleanly.', 'Another open note.']);

    const insensitive = findMatchesInDoc(doc, 'open', false);
    expect(insensitive).toHaveLength(3);

    const sensitive = findMatchesInDoc(doc, 'Open', true);
    expect(sensitive).toHaveLength(1);
    expect(sensitive[0]).toEqual({ from: 1, to: 5 });
  });

  it('returns empty matches for empty query and finds non-overlapping occurrences', () => {
    const doc = makeMockDoc(['aaaa']);
    expect(findMatchesInDoc(doc, '')).toEqual([]);
    expect(findMatchesInDoc(doc, 'aa')).toEqual([
      { from: 1, to: 3 },
      { from: 3, to: 5 },
    ]);
  });

  it('clamps and wraps match indices safely for Next/Prev navigation', () => {
    expect(clampMatchIndex(0, 0)).toBe(0);
    expect(clampMatchIndex(-2, 3)).toBe(0);
    expect(clampMatchIndex(5, 3)).toBe(2);

    expect(wrapMatchIndex(0, -1, 4)).toBe(3);
    expect(wrapMatchIndex(3, 1, 4)).toBe(0);
    expect(wrapMatchIndex(1, 1, 4)).toBe(2);
    expect(wrapMatchIndex(0, 1, 0)).toBe(0);
  });

  it('replaces a single match and replaces all matches in reverse order without position drift', () => {
    const single = makeBufferTransaction('alpha beta alpha');
    replaceSingleMatch(single.tr, { from: 6, to: 10 }, 'gamma');
    expect(single.getContent()).toBe('alpha gamma alpha');

    const all = makeBufferTransaction('foo one foo two foo');
    const count = replaceAllMatches(
      all.tr,
      [
        { from: 0, to: 3 },
        { from: 8, to: 11 },
        { from: 16, to: 19 },
      ],
      'bar',
    );
    expect(count).toBe(3);
    expect(all.getContent()).toBe('bar one bar two bar');
    expect(all.calls.map((c) => c.from)).toEqual([16, 8, 0]);
  });

  it('supports deleting matches when replacement is empty string', () => {
    const tx = makeBufferTransaction('keep [remove] keep');
    replaceSingleMatch(tx.tr, { from: 5, to: 14 }, '');
    expect(tx.getContent()).toBe('keep keep');
  });

  it('finds a word that is split by a mark inside one paragraph', () => {
    const doc = makeMarkedDoc();
    const matches = findMatchesInDoc(doc, 'bold', false);

    expect(matches).toHaveLength(1);
    // "bo" + "ld" spans two text nodes; the match covers both of them.
    const paragraph = doc.child(0);
    expect(paragraph.textContent.startsWith('the bold word')).toBe(true);
    expect(doc.textBetween(matches[0].from, matches[0].to)).toBe('bold');
  });

  it('finds a word that is split by a link mark', () => {
    const doc = makeMarkedDoc();
    const matches = findMatchesInDoc(doc, 'match', false);

    expect(matches).toHaveLength(1);
    expect(doc.textBetween(matches[0].from, matches[0].to)).toBe('match');
  });

  it('does not match across the border between two paragraphs', () => {
    const doc = makeMarkedDoc();
    // The first paragraph ends with "word" and the second starts with "a".
    expect(findMatchesInDoc(doc, 'da', false)).toHaveLength(0);
  });
});
