import { describe, expect, it } from 'vitest';
import { applyBandEdit, readBandRevisions, remapBandRevisions } from '../src/core/bandRevisions';
import {
  MAX_HEADER_FOOTER_LENGTH,
  splitHeaderFooterTemplate,
  stripBandDeletions,
} from '../src/core/headerFooterTemplate';
import { bandChunks } from '../src/core/bandChunks';
import { newChangeId } from '../src/core/trackChanges';
import type { HeaderFooterContext } from '../src/core/headerFooterTemplate';
import type { BandRevision } from '../src/types/document';

const AUTHOR = 'Ada';
const DATE = '2026-12-08T10:00:00.000Z';

const recorder = {
  author: AUTHOR,
  date: DATE,
  newChangeId,
};

/** A deletion of one range, the shape the engine keeps a change in. */
function del(changeId: string, start: number, end: number): BandRevision {
  return { kind: 'deletion', changeId, author: AUTHOR, date: DATE, start, end };
}

/** An insertion of one range. */
function ins(changeId: string, start: number, end: number): BandRevision {
  return { kind: 'insertion', changeId, author: AUTHOR, date: DATE, start, end };
}

describe('The chunks of a band half', () => {
  it('keeps a half without records one plain chunk', () => {
    expect(bandChunks('Chapter two', undefined)).toEqual([
      { kind: 'plain', text: 'Chapter two' },
    ]);
  });

  it('splits a half at its records and keeps the gaps plain', () => {
    const revisions = [ins('c1', 8, 13), del('c2', 13, 16)];
    expect(bandChunks('Chapter threetwo', revisions)).toEqual([
      { kind: 'plain', text: 'Chapter ' },
      { kind: 'insertion', text: 'three', revision: revisions[0] },
      { kind: 'deletion', text: 'two', revision: revisions[1] },
    ]);
  });

  it('walks the records sorted, whatever order the store kept them', () => {
    const chunks = bandChunks('ab', [del('c2', 1, 2), ins('c1', 0, 1)]);
    expect(chunks.map((chunk) => chunk.kind)).toEqual(['insertion', 'deletion']);
  });
});

describe('The recorded edit of a band half', () => {
  it('turns text taken out into a deletion the line keeps', () => {
    const result = applyBandEdit('Chapter two', [], 'Chapter ', recorder);

    expect(result.applied).toBe(true);
    expect(result.template).toBe('Chapter two');
    expect(result.revisions).toEqual([del(result.revisions[0].changeId, 8, 11)]);
  });

  it('turns text put in into an insertion beside the deletion', () => {
    const result = applyBandEdit('Chapter two', [], 'Chapter three', recorder);

    // The diff keeps the common "t", marks the rest: the deletion keeps its
    // text where it sat, so the new text goes behind it.
    expect(result.template).toBe('Chapter twohree');
    expect(result.revisions.map((revision) => revision.kind)).toEqual(['deletion', 'insertion']);
    expect(result.revisions[0]).toMatchObject({ start: 9, end: 11 });
    expect(result.revisions[1]).toMatchObject({ start: 11, end: 15 });
  });

  it('joins the edits of one keystroke run into one change', () => {
    const first = applyBandEdit('Chapter ', [], 'Chapter a', recorder);
    const second = applyBandEdit(first.template, first.revisions, 'Chapter ab', recorder);

    expect(second.revisions).toHaveLength(1);
    expect(second.revisions[0]).toMatchObject({ kind: 'insertion', start: 8, end: 10 });
    expect(second.revisions[0].changeId).toBe(first.revisions[0].changeId);
  });

  it('drops text a revision already covered instead of deleting it twice', () => {
    // "three" is an insertion; typing over it takes it out for good.
    const template = 'Chapter three';
    const revisions = [ins('c1', 8, 13)];
    const result = applyBandEdit(template, revisions, 'Chapter ', recorder);

    expect(result.template).toBe('Chapter ');
    expect(result.revisions).toEqual([]);
  });

  it('accepts a deletion where the edit removes it again', () => {
    const template = 'Chapter threetwo';
    const revisions = [del('c2', 13, 16)];
    const result = applyBandEdit(template, revisions, 'Chapter three', recorder);

    expect(result.template).toBe('Chapter three');
    expect(result.revisions).toEqual([]);
  });

  it('shifts the records of the text behind the edit with the change', () => {
    // Replacing "two" with "three" keeps the deletion and adds the insertion,
    // so the text behind grows by five characters and "old" moves with it.
    const result = applyBandEdit('Chapter two old', [ins('c1', 12, 15)], 'Chapter three old', recorder);

    expect(result.template).toBe('Chapter twohree old');
    expect(result.revisions[0]).toMatchObject({ kind: 'deletion', start: 9, end: 11 });
    expect(result.revisions[1]).toMatchObject({ kind: 'insertion', start: 11, end: 15 });
    expect(result.revisions[2]).toMatchObject({ changeId: 'c1', start: 16, end: 19 });
  });

  it('never cuts a surrogate pair in two', () => {
    const result = applyBandEdit('a 🎉 b', [], 'ab', recorder);

    // The emoji and the spaces around it stay in the line as one deletion.
    expect(result.template).toBe('a 🎉 b');
    expect(result.revisions[0]).toMatchObject({ start: 1, end: 5 });
    expect(result.template.slice(1, 5)).toBe(' 🎉 ');
  });

  it('refuses an edit that would grow the half past its limit', () => {
    const long = 'x'.repeat(MAX_HEADER_FOOTER_LENGTH - 1);
    const result = applyBandEdit(long, [], `${long}yy`, recorder);

    expect(result.applied).toBe(false);
    expect(result.template).toBe(long);
    expect(result.revisions).toEqual([]);
  });
});

describe('The records across an edit made while the recording is off', () => {
  it('shifts the records behind the edit with the text', () => {
    const revisions = [ins('c1', 8, 11)];
    const remapped = remapBandRevisions('Chapter two', revisions, 'Chapter two and more');

    expect(remapped[0]).toMatchObject({ changeId: 'c1', start: 8, end: 11 });
  });

  it('shrinks a record the edit cuts into', () => {
    const remapped = remapBandRevisions('Chapter threetwo', [del('c2', 8, 12)], 'Chapter two');

    // The record keeps the piece of its range the edit left standing.
    expect(remapped).toEqual([del('c2', 8, 9)]);
  });

  it('drops a record that loses its whole text', () => {
    const remapped = remapBandRevisions('Chapter two', [del('c2', 8, 11)], 'Chapter ');

    expect(remapped).toEqual([]);
  });

  it('keeps the records of a half that does not change', () => {
    const revisions = [ins('c1', 0, 5)];
    expect(remapBandRevisions('words', revisions, 'words')).toEqual(revisions);
  });
});

describe('The records a stored band carries', () => {
  it('reads the two halves of a band into their own records', () => {
    const raw = { left: [ins('c1', 0, 2)], right: [del('c2', 3, 5)] };
    const read = readBandRevisions('two text', 'right text', raw);

    expect(read?.left).toEqual([ins('c1', 0, 2)]);
    expect(read?.right).toEqual([del('c2', 3, 5)]);
  });

  it('leaves a broken store out instead of pointing a review past the text', () => {
    expect(readBandRevisions('one', '', undefined)).toBeUndefined();
    expect(readBandRevisions('one', '', { left: 'no array' })).toBeUndefined();
    expect(readBandRevisions('one', '', { left: [] })).toBeUndefined();
  });

  it('drops a record that names no real change or points past the half', () => {
    const read = readBandRevisions('two', '', {
      left: [
        { kind: 'unknown', changeId: 'c1', author: AUTHOR, date: DATE, start: 0, end: 1 },
        { kind: 'deletion', changeId: '', author: AUTHOR, date: DATE, start: 0, end: 1 },
        { kind: 'deletion', changeId: 'c2', author: AUTHOR, date: DATE, start: 1, end: 1 },
        { kind: 'deletion', changeId: 'c3', author: AUTHOR, date: DATE, start: 0, end: 99 },
        { kind: 'deletion', changeId: 'c4', author: AUTHOR, date: DATE, start: 0, end: 2 },
      ],
    });

    // A range past the half is clamped into it, not dropped.
    expect(read?.left).toEqual([del('c4', 0, 2), del('c3', 0, 3)]);
  });
});

describe('The text a band shows once its changes are accepted', () => {
  const context: HeaderFooterContext = {
    title: 'My Report',
    page: 1,
    total: 1,
    pageSize: 'A4',
    orientation: 'portrait',
  };

  it('strips the text a deletion keeps from the resolved line', () => {
    expect(stripBandDeletions('Chapter threetwo', [del('c2', 13, 16)])).toBe('Chapter three');
  });

  it('resolves the segments of a half over the text that stays', () => {
    const segments = splitHeaderFooterTemplate('Page {page} of {total}', context);
    expect(segments).toEqual([
      { kind: 'text', text: 'Page ' },
      { kind: 'page' },
      { kind: 'text', text: ' of ' },
      { kind: 'total' },
    ]);
  });

  it('keeps a half without records as it is', () => {
    expect(stripBandDeletions('Chapter two', undefined)).toBe('Chapter two');
  });
});
