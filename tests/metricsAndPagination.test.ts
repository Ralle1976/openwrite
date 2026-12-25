import { describe, expect, it } from 'vitest';
import { computeDocumentMetrics, countParagraphs, extractOutline } from '../src/core/metrics';
import { paginateHtmlBlocks } from '../src/core/pagination';
import { SAMPLE_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

describe('Document metrics and outline extraction (AT-4)', () => {
  it('computes accurate metrics for empty documents', () => {
    const metrics = computeDocumentMetrics({ type: 'doc', content: [] });
    expect(metrics.words).toBe(0);
    expect(metrics.characters).toBe(0);
    expect(metrics.charactersNoSpaces).toBe(0);
    expect(metrics.paragraphs).toBe(0);
    expect(metrics.readingMinutes).toBe(0);
    expect(metrics.estimatedPages).toBe(1);
  });

  it('counts non-empty paragraphs across containers while ignoring blank paragraphs', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'First body paragraph.' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: '   ' }] },
        {
          type: 'blockquote',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quoted paragraph.' }] }],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'List item.' }] }],
            },
          ],
        },
      ],
    };

    expect(countParagraphs(doc)).toBe(4);
    const metrics = computeDocumentMetrics(doc);
    expect(metrics.paragraphs).toBe(4);
    expect(metrics.words).toBe(8);
    expect(metrics.charactersNoSpaces).toBeLessThan(metrics.characters);
    expect(metrics.readingMinutes).toBe(1);
  });

  it('computes deterministic word count, paragraphs, and outline for default document', () => {
    const metrics = computeDocumentMetrics(SAMPLE_DOCUMENT_CONTENT);
    expect(metrics.words).toBeGreaterThan(80);
    expect(metrics.paragraphs).toBeGreaterThan(5);
    expect(metrics.readingMinutes).toBeGreaterThanOrEqual(1);

    const outline = extractOutline(SAMPLE_DOCUMENT_CONTENT);
    expect(outline).toHaveLength(4);
    expect(outline[0]).toMatchObject({ level: 1, text: 'Q4 Local-First Architecture Brief' });
    expect(outline[1]).toMatchObject({ level: 2, text: '1. Core Design Principles' });
    expect(outline[3]).toMatchObject({ level: 3, text: 'Release Checklist' });
  });

  it('counts the final text: a tracked deletion leaves the word and character counts', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Keep this sentence.' },
            {
              type: 'text',
              text: ' outdated words',
              marks: [
                {
                  type: 'deletion',
                  attrs: { changeId: 'c-1', author: 'Ada', date: '2026-12-07T00:00:00.000Z' },
                },
              ],
            },
            {
              type: 'text',
              text: ' plus insert',
              marks: [
                {
                  type: 'insertion',
                  attrs: { changeId: 'c-2', author: 'Ada', date: '2026-12-07T00:00:00.000Z' },
                },
              ],
            },
          ],
        },
      ],
    };

    const metrics = computeDocumentMetrics(doc);
    expect(metrics.words).toBe(5); // "Keep this sentence." + "plus insert"
    expect(metrics.characters).toBe('Keep this sentence. plus insert'.length);
    expect(metrics.charactersNoSpaces).toBe('Keepthissentence.plusinsert'.length);
  });

  it('counts paragraphs of the final text: a paragraph whose only text is a tracked deletion is no paragraph', () => {
    const deleted = (text: string, changeId: string): TipTapNode => ({
      type: 'text',
      text,
      marks: [
        { type: 'deletion', attrs: { changeId, author: 'Ada', date: '2026-12-07T00:00:00.000Z' } },
      ],
    });
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [deleted('only on its way out', 'c-1')] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Stays.' }] },
      ],
    };

    // Without the final-text option the paragraph still stands.
    expect(countParagraphs(doc)).toBe(2);
    expect(countParagraphs(doc, { finalText: true })).toBe(1);
    const metrics = computeDocumentMetrics(doc);
    expect(metrics.paragraphs).toBe(1);
    expect(metrics.words).toBe(1);
  });

  it('counts paragraphs of the final text: a paragraph whose break is deleted counts as one', () => {
    // The break behind the left paragraph is on its way out, so the two
    // paragraphs become one in the final document.
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { markChangeKind: 'deletion' },
          content: [{ type: 'text', text: 'Merges into the next one.' }],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Stays.' }] },
      ],
    };

    expect(countParagraphs(doc, { finalText: true })).toBe(1);
  });

  it('never counts fewer paragraphs than there are: an empty paragraph with a deleted break', () => {
    // An empty paragraph carries no place of its own, so the break behind it
    // takes nothing back from the paragraph that follows it.
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { markChangeKind: 'deletion' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'Stays.' }] },
      ],
    };

    expect(countParagraphs(doc, { finalText: true })).toBe(1);
    expect(computeDocumentMetrics(doc).paragraphs).toBe(1);
  });

  it('never counts a negative number of paragraphs', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { markChangeKind: 'deletion' } },
        { type: 'paragraph', attrs: { markChangeKind: 'deletion' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'Stays.' }] },
      ],
    };

    expect(countParagraphs(doc, { finalText: true })).toBe(1);
  });

  it('extracts H1-H3 outline indices cleanly even when H4 headings are present', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Intro' }] },
        { type: 'heading', attrs: { level: 4 }, content: [{ type: 'text', text: 'Minor Note' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Details' }] },
        {
          type: 'blockquote',
          content: [
            { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Nested' }] },
          ],
        },
      ],
    };

    const outline = extractOutline(doc);
    expect(outline).toEqual([
      { id: 'heading-0', level: 1, text: 'Intro', index: 0 },
      { id: 'heading-1', level: 2, text: 'Details', index: 1 },
      { id: 'heading-2', level: 3, text: 'Nested', index: 2 },
    ]);
  });
});

describe('Pagination engine (AT-5)', () => {
  it('splits large block lists into deterministic A4 and Letter pages', () => {
    const longParagraph = `<p>${'OpenWrite deterministic pagination test sentence. '.repeat(12)}</p>`;
    const blocks = Array.from({ length: 18 }, () => longParagraph);

    const a4Pages = paginateHtmlBlocks(blocks, 'A4');
    const letterPages = paginateHtmlBlocks(blocks, 'Letter');

    expect(a4Pages.length).toBeGreaterThan(1);
    expect(letterPages.length).toBeGreaterThanOrEqual(a4Pages.length);
    expect(a4Pages[0].pageNumber).toBe(1);
    expect(a4Pages[a4Pages.length - 1].pageNumber).toBe(a4Pages.length);
  });

  it('paginates A5 with a page weight of its own', () => {
    const blocks = Array.from({ length: 45 }, () => '<p>Short line.</p>');
    const pages = (pageSize: 'A4' | 'Letter' | 'A5') => paginateHtmlBlocks(blocks, pageSize).length;

    // Twenty weight units a page hold ten of these paragraphs; A4 and Letter
    // hold twenty-two and twenty-one.
    expect(pages('A5')).toBe(5);
    expect(pages('Letter')).toBe(3);
    expect(pages('A4')).toBe(3);

    // The default bands take three units: eight paragraphs to a page.
    expect(paginateHtmlBlocks(blocks, { ...DEFAULT_PAGE_SETUP, pageSize: 'A5' })).toHaveLength(6);
  });

  it('prints the paragraphs a deleted break joins as one paragraph', () => {
    const pages = paginateHtmlBlocks(
      [
        '<p data-mark-kind="deletion">Alpha</p>',
        '<p>Beta</p>',
      ],
      'A4',
    );

    expect(pages).toHaveLength(1);
    expect(pages[0].htmlBlocks).toEqual(['<p>AlphaBeta</p>']);
  });

  it('prints an empty paragraph behind a deleted break without an empty line', () => {
    const pages = paginateHtmlBlocks(
      [
        '<p data-mark-kind="deletion"><br></p>',
        '<p>Stays.</p>',
      ],
      'A4',
    );

    expect(pages).toHaveLength(1);
    expect(pages[0].htmlBlocks).toEqual(['<p>Stays.</p>']);
  });

  it('counts words and characters across table cells without gluing neighbouring cells (#33)', () => {
    const cell = (text: string): TipTapNode => ({
      type: 'tableCell',
      content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    });
    const tableDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [cell('alpha'), cell('beta')] },
            { type: 'tableRow', content: [cell('gamma'), cell('delta')] },
          ],
        },
      ],
    };

    const metrics = computeDocumentMetrics(tableDoc);
    expect(metrics.words).toBe(4);
    expect(metrics.paragraphs).toBe(4);
    expect(metrics.charactersNoSpaces).toBe('alphabetagammadelta'.length);
  });
});
