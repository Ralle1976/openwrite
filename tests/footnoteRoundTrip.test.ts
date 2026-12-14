import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { computeDocumentMetrics } from '../src/core/metrics';
import { paginateHtmlBlocks } from '../src/core/pagination';
import type { TipTapNode } from '../src/types/document';
import { toArrayBuffer } from './helpers/paragraphMarkFixtures';

const AUTHOR = 'Ada';
const DATE = '2026-12-07T10:00:00.000Z';

/** One reference atom of the body. */
const ref = (id: string, kind: 'footnote' | 'endnote' = 'footnote') => ({
  type: 'footnoteReference',
  attrs: { footnoteId: id, kind },
});

/** One note of the trailing list. */
const note = (id: string, kind: 'footnote' | 'endnote', text: string): TipTapNode => ({
  type: 'footnote',
  attrs: { id, kind },
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

/** A document that references three notes: two footnotes and one endnote. */
function notesDoc(): TipTapNode {
  return {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Body before' },
          ref('fn-alpha'),
          { type: 'text', text: ' middle' },
          ref('fn-beta'),
          { type: 'text', text: ' tail' },
          ref('en-gamma', 'endnote'),
          { type: 'text', text: '.' },
        ],
      },
      {
        type: 'footnotesList',
        content: [
          note('fn-alpha', 'footnote', 'Alpha note body.'),
          note('fn-beta', 'footnote', 'Beta note body.'),
          note('en-gamma', 'endnote', 'Gamma endnote body.'),
        ],
      },
    ],
  };
}

describe('Footnotes round-trip through the Word file (AT-F25, AT-F26)', () => {
  it('writes references, notes and endnotes into the parts of the file', async () => {
    const zip = await JSZip.loadAsync(toArrayBuffer(await exportDocxBytes('Notes', notesDoc())));
    const documentXml = (await zip.file('word/document.xml')!.async('string')) ?? '';
    const footnotesXml = (await zip.file('word/footnotes.xml')!.async('string')) ?? '';
    const endnotesXml = (await zip.file('word/endnotes.xml')!.async('string')) ?? '';

    // The references live in the body, the endnote as its own reference kind.
    expect(documentXml).toContain('<w:footnoteReference w:id=');
    expect(documentXml).toContain('<w:endnoteReference w:id=');
    expect(footnotesXml).toContain('Alpha note body.');
    expect(footnotesXml).toContain('Beta note body.');
    expect(endnotesXml).toContain('Gamma endnote body.');
    // The numbering format the file names for its own footnotes.
    expect(documentXml).toContain('<w:footnotePr><w:numFmt w:val="decimal"/></w:footnotePr>');
  });

  it('reads its own file back with the references and the note texts', async () => {
    const bytes = await exportDocxBytes('Notes', notesDoc());
    const { html } = await importDocxBuffer(toArrayBuffer(bytes));

    // Three references in body order, two footnotes then the endnote; the
    // kind attributes of the trailing section do not count as references.
    const refKinds = [...html.matchAll(/class="ow-footnote-ref"[^>]*data-footnote-kind="(footnote|endnote)"/g)].map(
      (match) => match[1],
    );
    expect(refKinds).toEqual(['footnote', 'footnote', 'endnote']);
    expect(html.indexOf('Body before')).toBeLessThan(html.indexOf('ow-footnote-ref'));
    expect(html.indexOf('middle')).toBeGreaterThan(html.indexOf('ow-footnote-ref'));

    // The notes join as the trailing section the editor keeps.
    expect(html).toContain('data-ow-footnotes="true"');
    expect(html).toContain('Alpha note body.');
    expect(html).toContain('Beta note body.');
    expect(html).toContain('Gamma endnote body.');
    const endnoteIndex = html.indexOf('Gamma endnote body.');
    expect(html.slice(endnoteIndex - 200, endnoteIndex)).toContain('data-footnote-kind="endnote"');
  });
});

describe('Footnotes round-trip through the OpenDocument file (AT-F25, AT-F26)', () => {
  it('writes notes as text:note with citation and body', async () => {
    const zip = await JSZip.loadAsync(toArrayBuffer(await exportOdtBytes('Notes', notesDoc())));
    const contentXml = (await zip.file('content.xml')!.async('string')) ?? '';

    expect(contentXml).toContain('<text:note text:id="ftn1" text:note-class="footnote">');
    expect(contentXml).toContain('<text:note text:id="ftn2" text:note-class="footnote">');
    // The endnote numbers in a sequence of its own.
    expect(contentXml).toContain('<text:note text:id="ftn1" text:note-class="endnote">');
    expect(contentXml).toContain('<text:note-citation>1</text:note-citation>');
    expect(contentXml).toContain('<text:note-citation>2</text:note-citation>');
    expect(contentXml).toContain('Alpha note body.');
    expect(contentXml).toContain('Beta note body.');
    expect(contentXml).toContain('Gamma endnote body.');
  });

  it('reads its own file back with the references and the note texts', async () => {
    const bytes = await exportOdtBytes('Notes', notesDoc());
    const result = await importOdtBuffer(toArrayBuffer(bytes));
    const html = result.html;

    const refKinds = [...html.matchAll(/class="ow-footnote-ref"[^>]*data-footnote-kind="(footnote|endnote)"/g)].map(
      (match) => match[1],
    );
    expect(refKinds).toEqual(['footnote', 'footnote', 'endnote']);
    expect(html).toContain('data-ow-footnotes="true"');
    expect(html).toContain('Alpha note body.');
    expect(html).toContain('Beta note body.');
    expect(html).toContain('Gamma endnote body.');
  });
});

describe('Notes reach the page and the metrics (AT-F27)', () => {
  it('numbers the notes of a page per kind and carries their bodies', () => {
    const slices = paginateHtmlBlocks(
      [
        '<p>Body one <sup class="ow-footnote-ref" data-footnote-id="fn-1" data-footnote-kind="footnote"></sup> and an endnote <sup class="ow-footnote-ref" data-footnote-id="en-1" data-footnote-kind="endnote"></sup>.</p>',
        '<div class="ow-footnotes" data-ow-footnotes="true"><div class="ow-footnote" data-footnote-id="fn-1" data-footnote-kind="footnote"><p>Alpha body.</p></div><div class="ow-footnote" data-footnote-id="en-1" data-footnote-kind="endnote"><p>Gamma body.</p></div></div>',
      ],
      'A4',
    );

    expect(slices).toHaveLength(1);
    expect(slices[0]!.notes).toHaveLength(2);
    // Each page note names its note and the number its reference baked.
    expect(slices[0]!.notes[0]).toContain('Alpha body.');
    expect(slices[0]!.notes[0]).toContain('data-footnote-number="1"');
    expect(slices[0]!.notes[0]).toContain('data-footnote-id="fn-1"');
    expect(slices[0]!.notes[1]).toContain('Gamma body.');
    expect(slices[0]!.notes[1]).toContain('data-footnote-number="1"');
    expect(slices[0]!.notes[1]).toContain('data-footnote-id="en-1"');
  });

  it('counts the words of the notes with the document', () => {
    const metrics = computeDocumentMetrics(notesDoc());
    // Four body words plus the three words of each of the three notes.
    expect(metrics.words).toBe(13);
  });

  it('does not count the words of a note that a tracked deletion removes', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Body words here' }] },
        {
          type: 'footnotesList',
          content: [
            {
              type: 'footnote',
              attrs: { id: 'fn-del', kind: 'footnote' },
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'kept ' },
                    {
                      type: 'text',
                      text: 'gone',
                      marks: [{ type: 'deletion', attrs: { changeId: 'c-1', author: AUTHOR, date: DATE } }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    // One body word, "kept" stays, "gone" is on its way out.
    expect(computeDocumentMetrics(doc).words).toBe(4);
  });
});
