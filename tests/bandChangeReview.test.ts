import { describe, expect, it } from 'vitest';
import {
  collectBandChanges,
  resolveAllBandChanges,
  resolveBandChange,
  withBandEdit,
} from '../src/core/bandChangeReview';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { newChangeId } from '../src/core/trackChanges';
import type { PageSetup } from '../src/types/document';

const AUTHOR = 'Ada';
const DATE = '2026-12-08T10:00:00.000Z';
const OPTIONS = { tracking: true, author: AUTHOR, date: DATE, newChangeId };

/** A setup whose running header carries a deletion and an insertion on the left. */
function trackedSetup(): PageSetup {
  return {
    ...DEFAULT_PAGE_SETUP,
    header: {
      enabled: true,
      left: 'Chapter twohree',
      right: '',
      revisions: {
        left: [
          { kind: 'deletion', changeId: 'c-del', author: AUTHOR, date: DATE, start: 9, end: 11 },
          { kind: 'insertion', changeId: 'c-ins', author: AUTHOR, date: DATE, start: 11, end: 15 },
        ],
      },
    },
  };
}

/** A setup that carries its own bands for the first page and the even pages. */
function variantSetup(): PageSetup {
  return {
    ...trackedSetup(),
    header: { enabled: true, left: 'Running', right: '' },
    firstPage: {
      header: {
        enabled: true,
        left: 'Title twohree',
        right: '',
        revisions: {
          left: [
            { kind: 'deletion', changeId: 'c-first', author: AUTHOR, date: DATE, start: 6, end: 9 },
          ],
        },
      },
    },
    evenPage: {
      header: {
        enabled: true,
        left: 'Even twohree',
        right: '',
        revisions: {
          left: [
            { kind: 'insertion', changeId: 'c-even', author: AUTHOR, date: DATE, start: 5, end: 11 },
          ],
        },
      },
    },
  };
}

describe('An edit of a band half, recorded into the page setup', () => {
  it('records the edit under tracking: text taken out stays, text put in is marked', () => {
    const next = withBandEdit(trackedSetup(), 'header', 'left', 'Chapter one', 'running', OPTIONS);

    // The whole old change went out with the edit; the "t" no revision
    // covered becomes a deletion, the typed "one" an insertion beside it.
    expect(next.header.left).toBe('Chapter tone');
    const revisions = next.header.revisions?.left ?? [];
    expect(revisions.map((record) => record.kind)).toEqual(['deletion', 'insertion']);
    expect(revisions[0]).toMatchObject({ start: 8, end: 9 });
    expect(revisions[1]).toMatchObject({ start: 9, end: 12 });
  });

  it('shifts the records without recording when tracking is off', () => {
    const next = withBandEdit(trackedSetup(), 'header', 'left', 'Chapter two', 'running', {
      ...OPTIONS,
      tracking: false,
    });

    expect(next.header.left).toBe('Chapter two');
    // The insertion lost its text, the deletion keeps the "wo" it keeps marked.
    expect(next.header.revisions?.left).toEqual([
      { kind: 'deletion', changeId: 'c-del', author: AUTHOR, date: DATE, start: 9, end: 11 },
    ]);
  });

  it('refuses an edit whose half would grow past its limit', () => {
    const long = 'x'.repeat(200);
    const setup: PageSetup = { ...DEFAULT_PAGE_SETUP, header: { enabled: true, left: long, right: '' } };
    const next = withBandEdit(setup, 'header', 'left', `${long.slice(0, 197)}yy`, 'running', OPTIONS);

    expect(next).toBe(setup);
  });
});

describe('The open changes of every band (AT-E35)', () => {
  it('lists the changes of the running band with the band they sit in', () => {
    const changes = collectBandChanges(trackedSetup());

    expect(changes).toHaveLength(2);
    expect(changes[0]).toMatchObject({
      changeId: 'c-del',
      kind: 'deletion',
      band: 'header',
      side: 'left',
      variant: 'running',
      text: 'wo',
    });
  });

  it('lists the changes of the bands a variant carries as its own, and only those', () => {
    const changes = collectBandChanges(variantSetup());

    // The running band carries no records, and a variant with its own band
    // never lists the running band's changes behind its own.
    expect(changes.map((change) => `${change.variant}:${change.changeId}`)).toEqual([
      'first:c-first',
      'even:c-even',
    ]);
  });
});

describe('One change of a band resolved (AT-E35)', () => {
  it('accepts a deletion: its text goes and the records behind shift', () => {
    const next = resolveBandChange(trackedSetup(), 'c-del', 'accept');

    expect(next.header.left).toBe('Chapter three');
    expect(next.header.revisions?.left).toEqual([
      { kind: 'insertion', changeId: 'c-ins', author: AUTHOR, date: DATE, start: 9, end: 13 },
    ]);
  });

  it('rejects a deletion: the text stays, unmarked', () => {
    const next = resolveBandChange(trackedSetup(), 'c-del', 'reject');

    expect(next.header.left).toBe('Chapter twohree');
    expect(next.header.revisions?.left).toEqual([
      { kind: 'insertion', changeId: 'c-ins', author: AUTHOR, date: DATE, start: 11, end: 15 },
    ]);
  });

  it('accepts an insertion: the text stays as ordinary text of the half', () => {
    const next = resolveBandChange(trackedSetup(), 'c-ins', 'accept');

    expect(next.header.left).toBe('Chapter twohree');
    expect(next.header.revisions?.left).toEqual([
      { kind: 'deletion', changeId: 'c-del', author: AUTHOR, date: DATE, start: 9, end: 11 },
    ]);
  });

  it('rejects an insertion: the text goes', () => {
    const next = resolveBandChange(trackedSetup(), 'c-ins', 'reject');

    expect(next.header.left).toBe('Chapter two');
    expect(next.header.revisions?.left).toEqual([
      { kind: 'deletion', changeId: 'c-del', author: AUTHOR, date: DATE, start: 9, end: 11 },
    ]);
  });

  it('resolves the change in the band of the variant that carries it', () => {
    const next = resolveBandChange(variantSetup(), 'c-first', 'accept');

    expect(next.firstPage?.header?.left).toBe('Title hree');
    expect(next.firstPage?.header?.revisions).toBeUndefined();
    // The other variants stay as they are.
    expect(next.evenPage?.header?.revisions?.left).toHaveLength(1);
    expect(next.header.revisions).toBeUndefined();
  });
});

describe('Every change of every band resolved at once (AT-E35)', () => {
  it('accepts all: deletions go, insertions stay as plain text', () => {
    const next = resolveAllBandChanges(variantSetup(), 'accept');

    expect(next.header.left).toBe('Running');
    expect(next.firstPage?.header?.left).toBe('Title hree');
    expect(next.evenPage?.header?.left).toBe('Even twohree');
    expect(next.header.revisions).toBeUndefined();
    expect(next.firstPage?.header?.revisions).toBeUndefined();
    expect(next.evenPage?.header?.revisions).toBeUndefined();
  });
});
