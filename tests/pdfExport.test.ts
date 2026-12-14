import { describe, expect, it } from 'vitest';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import { layoutBlocks } from '../src/core/pdf/layout';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

function decode(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

function countPages(pdf: string): number {
  return (pdf.match(/\/Type \/Page[^s]/g) ?? []).length;
}

const simpleDoc: TipTapNode = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Report' }] },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'The body of the report is written here.' }],
    },
  ],
};

describe('PDF export (AT-F18)', () => {
  it('writes a real PDF file with a header, a cross reference table and an EOF marker', async () => {
    const bytes = await exportPdfBytes('Report', simpleDoc, [], DEFAULT_PAGE_SETUP);
    const pdf = decode(bytes);

    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('/Type /Catalog');
    expect(pdf).toContain('/Type /Pages');
    expect(pdf).toContain('/Type /Page');
    expect(pdf).toContain('xref');
    expect(pdf).toContain('trailer');
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('writes the text of the document into the page content', async () => {
    const bytes = await exportPdfBytes('Report', simpleDoc, [], DEFAULT_PAGE_SETUP);
    const pdf = decode(bytes);

    expect(pdf).toContain('(Report) Tj');
    expect(pdf).toContain('(The body of the report is written here.) Tj');
  });

  it('uses the paper size of the page setup', async () => {
    const bytes = await exportPdfBytes('Report', simpleDoc, [], DEFAULT_PAGE_SETUP);
    const pdf = decode(bytes);

    // A4 portrait is 595.28 x 841.89 points.
    expect(pdf).toContain('/MediaBox [0 0 595.28 841.89]');
  });

  it('uses the Letter paper size and the landscape orientation when asked for', async () => {
    const bytes = await exportPdfBytes('Report', simpleDoc, [], {
      ...DEFAULT_PAGE_SETUP,
      pageSize: 'Letter',
      orientation: 'landscape',
    });
    const pdf = decode(bytes);

    expect(pdf).toContain('/MediaBox [0 0 792 612]');
  });

  it('uses the A5 paper size when asked for', async () => {
    const bytes = await exportPdfBytes('Report', simpleDoc, [], {
      ...DEFAULT_PAGE_SETUP,
      pageSize: 'A5',
    });
    const pdf = decode(bytes);

    // A5 portrait is 419.53 x 595.28 points.
    expect(pdf).toContain('/MediaBox [0 0 419.53 595.28]');
  });

  it('starts a new page at a manual page break', async () => {
    const withBreak: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'First page.' }] },
        { type: 'pageBreak' },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second page.' }] },
      ],
    };

    const bytes = await exportPdfBytes('Report', withBreak, [], DEFAULT_PAGE_SETUP);
    const pdf = decode(bytes);

    expect(countPages(pdf)).toBe(2);
    expect(pdf).toContain('(First page.) Tj');
    expect(pdf).toContain('(Second page.) Tj');
  });

  it('writes the running header and the running footer on every page', async () => {
    const bytes = await exportPdfBytes('Quarterly Report', simpleDoc, [], {
      ...DEFAULT_PAGE_SETUP,
      header: { enabled: true, left: '{title}', right: '{size}' },
      footer: { enabled: true, left: 'OpenWrite', right: 'Page {page} of {total}' },
    });
    const pdf = decode(bytes);

    expect(pdf).toContain('(Quarterly Report) Tj');
    expect(pdf).toContain('(A4) Tj');
    expect(pdf).toContain('(Page 1 of 1) Tj');
  });

  it('writes a table with its cells into the page content', async () => {
    const withTable: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableHeader',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Head' }] }],
                },
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Value' }] }],
                },
              ],
            },
          ],
        },
      ],
    };

    const bytes = await exportPdfBytes('Table', withTable, [], DEFAULT_PAGE_SETUP);
    const pdf = decode(bytes);

    expect(pdf).toContain('(Head) Tj');
    expect(pdf).toContain('(Value) Tj');
    // The cell frame is drawn with a rectangle operator.
    expect(pdf).toContain(' re S');
  });

  it('appends the margin notes to the document', async () => {
    const bytes = await exportPdfBytes(
      'Report',
      simpleDoc,
      [
        {
          id: 'c1',
          author: 'Ralle',
          text: 'Check this number.',
          quote: 'report',
          createdAt: '2026-01-01T00:00:00.000Z',
          resolved: false,
        },
      ],
      DEFAULT_PAGE_SETUP,
    );
    const pdf = decode(bytes);

    expect(pdf).toContain('(Margin Notes) Tj');
    expect(pdf).toContain('Check this number.');
  });

  it('produces the same bytes for the same document', async () => {
    const first = await exportPdfBytes('Report', simpleDoc, [], DEFAULT_PAGE_SETUP);
    const second = await exportPdfBytes('Report', simpleDoc, [], DEFAULT_PAGE_SETUP);

    expect(decode(first)).toBe(decode(second));
  });

  it('lays out the paragraphs a deleted break joins as one block', () => {
    const blocks = layoutBlocks(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: { markChangeKind: 'deletion' },
            content: [{ type: 'text', text: 'Alpha' }],
          },
          { type: 'paragraph', content: [{ type: 'text', text: 'Beta' }] },
        ],
      },
      400,
      new Map(),
    );

    expect(blocks).toHaveLength(1);
    expect(blocks[0].kind).toBe('text');
    const text = (blocks[0] as Extract<typeof blocks[0], { kind: 'text' }>)
      .lines.flatMap((line) => line.segments.map((segment) => segment.text))
      .join('');
    expect(text).toBe('AlphaBeta');
  });

  it('exports footnotes, task checklists, nested lists, and Title/Subtitle style roles without polluting Outlines', async () => {
    const richDoc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { styleRole: 'title' }, content: [{ type: 'text', text: 'Main Title' }] },
        { type: 'paragraph', attrs: { styleRole: 'subtitle' }, content: [{ type: 'text', text: 'Subtitle Lead' }] },
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Overview' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Body sentence' },
            { type: 'footnoteReference', attrs: { footnoteId: 'fn-1', footnoteKind: 'footnote' } },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Checked item' }] }],
            },
            {
              type: 'taskItem',
              attrs: { checked: false },
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Pending item' }] },
                {
                  type: 'bulletList',
                  content: [
                    {
                      type: 'listItem',
                      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Sub item' }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'footnotesList',
          content: [
            {
              type: 'footnote',
              attrs: { id: 'fn-1', kind: 'footnote' },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Footnote body text' }] }],
            },
          ],
        },
      ],
    };

    const bytes = await exportPdfBytes('Styled PDF', richDoc, [], DEFAULT_PAGE_SETUP);
    const pdf = decode(bytes);

    expect(pdf).toContain('(Main Title) Tj');
    expect(pdf).toContain('(Subtitle Lead) Tj');
    expect(pdf).toContain('([1]) Tj');
    expect(pdf).toContain('(Footnotes) Tj');
    expect(pdf).toContain('([1] Footnote body text) Tj');
    expect(pdf).toContain('([x] ) Tj');
    expect(pdf).toContain('([ ] ) Tj');
    expect(pdf).toContain('Sub item) Tj');
    expect(pdf).toContain('/Title (Overview)');
    expect(pdf).not.toContain('/Title (Footnotes)');
  });
});
