import { describe, expect, it } from 'vitest';
import {
  mergeDeletedBreakBlocks,
  mergeDeletedBreakParagraphs,
} from '../src/core/finalText';

describe('Final text of paragraph-mark changes', () => {
  it('merges the paragraphs a deleted break joins', () => {
    const merged = mergeDeletedBreakParagraphs([
      {
        type: 'paragraph',
        attrs: { markChangeKind: 'deletion', markChangeId: 'c1' },
        content: [{ type: 'text', text: 'Alpha' }],
      },
      { type: 'paragraph', content: [{ type: 'text', text: 'Beta' }] },
    ]);

    expect(merged).toEqual([
      {
        type: 'paragraph',
        attrs: {},
        content: [
          { type: 'text', text: 'Alpha' },
          { type: 'text', text: 'Beta' },
        ],
      },
    ]);
  });

  it('folds a chain of deleted breaks into one paragraph', () => {
    const merged = mergeDeletedBreakParagraphs([
      {
        type: 'paragraph',
        attrs: { markChangeKind: 'deletion' },
        content: [{ type: 'text', text: 'Alpha' }],
      },
      {
        type: 'paragraph',
        attrs: { markChangeKind: 'deletion' },
        content: [{ type: 'text', text: 'Beta' }],
      },
      { type: 'paragraph', content: [{ type: 'text', text: 'Gamma' }] },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].content).toEqual([
      { type: 'text', text: 'Alpha' },
      { type: 'text', text: 'Beta' },
      { type: 'text', text: 'Gamma' },
    ]);
  });

  it('stops the merge at a heading the break runs into', () => {
    const merged = mergeDeletedBreakParagraphs([
      {
        type: 'paragraph',
        attrs: { markChangeKind: 'deletion' },
        content: [{ type: 'text', text: 'Alpha' }],
      },
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] },
    ]);

    expect(merged).toHaveLength(2);
    // The break stays recorded: the left paragraph keeps its mark attrs.
    expect(merged[0].attrs?.markChangeKind).toBe('deletion');
    expect(merged[1].type).toBe('heading');
  });

  it('takes the paragraph behind a heading with a deleted break into the heading', () => {
    const merged = mergeDeletedBreakParagraphs([
      {
        type: 'heading',
        attrs: { level: 1, markChangeKind: 'deletion', markChangeId: 'c1' },
        content: [{ type: 'text', text: 'Title' }],
      },
      { type: 'paragraph', content: [{ type: 'text', text: 'Beta' }] },
    ]);

    expect(merged).toEqual([
      {
        type: 'heading',
        attrs: { level: 1 },
        content: [
          { type: 'text', text: 'Title' },
          { type: 'text', text: 'Beta' },
        ],
      },
    ]);
  });

  it('leaves a marked heading that ends the document alone', () => {
    // No block follows to fold in, the way a break at the end of the file has
    // no pair: the heading stays the block it is and keeps its recorded break.
    const merged = mergeDeletedBreakParagraphs([
      {
        type: 'heading',
        attrs: { level: 1, markChangeKind: 'deletion', markChangeId: 'c1' },
        content: [{ type: 'text', text: 'Title' }],
      },
    ]);

    expect(merged).toEqual([
      {
        type: 'heading',
        attrs: { level: 1, markChangeKind: 'deletion', markChangeId: 'c1' },
        content: [{ type: 'text', text: 'Title' }],
      },
    ]);
  });

  it('keeps the paragraphs behind an inserted heading break apart', () => {
    const merged = mergeDeletedBreakParagraphs([
      {
        type: 'heading',
        attrs: { level: 2, markChangeKind: 'insertion' },
        content: [{ type: 'text', text: 'Title' }],
      },
      { type: 'paragraph', content: [{ type: 'text', text: 'Beta' }] },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0].type).toBe('heading');
  });

  it('keeps an insertion break and the unchanged paragraphs alone', () => {
    const merged = mergeDeletedBreakParagraphs([
      { type: 'paragraph', attrs: { markChangeKind: 'insertion' }, content: [{ type: 'text', text: 'Alpha' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Beta' }] },
    ]);

    expect(merged).toHaveLength(2);
  });

  it('does the same for the HTML blocks of the page preview', () => {
    const merged = mergeDeletedBreakBlocks([
      '<p data-mark-kind="deletion" data-mark-change-id="c1">Alpha</p>',
      '<p>Beta</p>',
    ]);

    expect(merged).toEqual(['<p>AlphaBeta</p>']);
  });

  it('strikes the br placeholder of an empty paragraph behind a deleted break', () => {
    const merged = mergeDeletedBreakBlocks([
      '<p data-mark-kind="deletion"><br></p>',
      '<p>Stays.</p>',
    ]);

    expect(merged).toEqual(['<p>Stays.</p>']);
  });

  it('keeps the style of the first paragraph and drops the mark attrs from the tag', () => {
    const merged = mergeDeletedBreakBlocks([
      '<p style="text-align: right" data-mark-kind="deletion">Alpha</p>',
      '<p style="text-align: right">Beta</p>',
    ]);

    expect(merged).toEqual(['<p style="text-align: right">AlphaBeta</p>']);
  });

  it('lets a heading behind the deleted break end the chain', () => {
    const merged = mergeDeletedBreakBlocks([
      '<p data-mark-kind="deletion">Alpha</p>',
      '<h1>Title</h1>',
      '<p>Beta</p>',
    ]);

    expect(merged).toEqual([
      '<p data-mark-kind="deletion">Alpha</p>',
      '<h1>Title</h1>',
      '<p>Beta</p>',
    ]);
  });

  it('lets a marked heading take the paragraph behind it in, tag kept', () => {
    const merged = mergeDeletedBreakBlocks([
      '<h1 data-mark-kind="deletion" data-mark-change-id="c1">Title</h1>',
      '<p>Beta</p>',
    ]);

    expect(merged).toEqual(['<h1>TitleBeta</h1>']);
  });

  it('leaves a marked heading that ends the document alone in the blocks too', () => {
    const merged = mergeDeletedBreakBlocks(['<h1 data-mark-kind="deletion">Title</h1>']);

    expect(merged).toEqual(['<h1 data-mark-kind="deletion">Title</h1>']);
  });

  it('merges across a chain in the HTML blocks too', () => {
    const merged = mergeDeletedBreakBlocks([
      '<p data-mark-kind="deletion">Alpha</p>',
      '<p data-mark-kind="deletion">Beta</p>',
      '<p>Gamma</p>',
    ]);

    expect(merged).toEqual(['<p>AlphaBetaGamma</p>']);
  });
});
