import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { applyDocxComments } from '../src/core/docxCommentsImport';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import type { DocumentComment, TipTapNode } from '../src/types/document';
import { toArrayBuffer } from './helpers/paragraphMarkFixtures';

const OPEN = '2026-12-05T10:00:00.000Z';

/** A text run a comment marks, optionally with a second comment over it. */
function marked(text: string, ids: string[]): TipTapNode {
  return {
    type: 'text',
    text,
    marks: ids.map((commentId) => ({ type: 'comment', attrs: { commentId } })),
  };
}

/** A document whose third comment spans both paragraphs. */
function commentDoc(): TipTapNode {
  return {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Draft opens ' },
          marked('with a flagged phrase', ['c1', 'c3']),
          { type: 'text', text: ' and a reply on it.' },
        ],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Second paragraph keeps ' },
          marked('its own flagged text', ['c2', 'c3']),
          { type: 'text', text: ' for the reply to answer.' },
        ],
      },
    ],
  };
}

/** One top-level comment, its reply and a range over both paragraphs. */
function commentDocComments(): DocumentComment[] {
  return [
    {
      id: 'c1',
      author: 'Ada Lovelace',
      text: 'Tighten the phrasing here.',
      quote: 'with a flagged phrase',
      createdAt: OPEN,
      resolved: false,
      initials: 'AL',
    },
    {
      id: 'c2',
      parentId: 'c1',
      author: 'Grace Hopper',
      text: 'Agreed, the tightened sentence reads better.',
      quote: 'its own flagged text',
      createdAt: '2026-12-06T11:30:00.000Z',
      resolved: true,
      initials: 'GH',
    },
    {
      id: 'c3',
      author: 'Kim Trail',
      text: 'The transition between these two sentences needs work.',
      quote: '',
      createdAt: '2026-12-06T09:15:00.000Z',
      resolved: false,
    },
  ];
}

describe('Comments round-trip through the Word file (AT-F28, AT-F29)', () => {
  it('writes comments, threading and the resolved state into the Word parts', async () => {
    const zip = await JSZip.loadAsync(
      toArrayBuffer(await exportDocxBytes('Comments', commentDoc(), commentDocComments())),
    );
    const documentXml = (await zip.file('word/document.xml')!.async('string')) ?? '';
    const commentsXml = (await zip.file('word/comments.xml')!.async('string')) ?? '';
    const extendedXml = (await zip.file('word/commentsExtended.xml')!.async('string')) ?? '';

    expect(documentXml).toContain('<w:commentRangeStart');
    expect(documentXml).toContain('<w:commentRangeEnd');
    expect(commentsXml).toContain('w:author="Ada Lovelace"');
    expect(commentsXml).toContain('w:initials="AL"');
    expect(commentsXml).toContain('2026-12-05');
    expect(commentsXml).toContain('Tighten the phrasing here.');
    // The reply names its parent and the resolved one is done.
    expect(extendedXml).toContain('w15:paraIdParent=');
    expect(extendedXml).toContain('w15:done="true"');
  });

  it('reads Word comments back with author, threading and resolved state', async () => {
    const bytes = await exportDocxBytes('Comments', commentDoc(), commentDocComments());
    const { html, comments } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(html).toContain('ow-comment-mark');
    const byAuthor = new Map(comments.map((c) => [c.author, c]));
    const ada = byAuthor.get('Ada Lovelace');
    const grace = byAuthor.get('Grace Hopper');
    const kim = byAuthor.get('Kim Trail');

    expect(ada?.text).toBe('Tighten the phrasing here.');
    expect(ada?.createdAt).toBe(OPEN);
    expect(ada?.initials).toBe('AL');
    expect(grace?.parentId).toBe(ada?.id);
    expect(grace?.resolved).toBe(true);
    // The range over both paragraphs names all the text it spans, the same
    // quote the OpenDocument import gives it.
    expect(kim?.quote).toBe(
      'with a flagged phrase and a reply on it. Second paragraph keeps its own flagged text',
    );
  });

  it('leaves no mark behind for a range whose comment is missing', async () => {
    const zip = new JSZip();
    zip.file(
      'word/comments.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:comment w:id="c1" w:author="Ada Lovelace" w:date="${OPEN}" w:initials="AL">
    <w:p><w:r><w:t>Tighten the phrasing here.</w:t></w:r></w:p>
  </w:comment>
</w:comments>`,
    );
    const buffer = await zip.generateAsync({ type: 'arraybuffer' });
    const html =
      '<p>Keep [[OW-CS:c1]]flagged[[OW-CE:c1]] and [[OW-CS:c9]]orphan[[OW-CE:c9]] text.</p>';
    const { html: marked, comments } = await applyDocxComments(html, buffer);

    expect(marked).toContain('data-comment-id="c1"');
    // The orphan range leaves no highlight: its text stays, its markers go.
    expect(marked).not.toContain('c9');
    expect(marked).toContain('orphan');
    expect(comments).toHaveLength(1);
  });
});

describe('Comments round-trip through the OpenDocument file (AT-F28, AT-F29)', () => {
  it('writes comments as annotation pairs with creator and date', async () => {
    const zip = await JSZip.loadAsync(
      toArrayBuffer(await exportOdtBytes('Comments', commentDoc(), commentDocComments())),
    );
    const contentXml = (await zip.file('content.xml')!.async('string')) ?? '';

    expect(contentXml).toContain('<office:annotation office:name="owc-0">');
    expect(contentXml).toContain('<office:annotation-end office:name="owc-0"/>');
    expect(contentXml).toContain('<dc:creator>Ada Lovelace</dc:creator>');
    expect(contentXml).toContain('<dc:date>2026-12-05T10:00:00.000Z</dc:date>');
    expect(contentXml).toContain('Tighten the phrasing here.');
    // The reply travels as its own annotation pair.
    expect(contentXml).toContain('<office:annotation office:name="owc-1">');
    // The range over both paragraphs opens in the first and ends in the second.
    const openSpan = contentXml.indexOf('<office:annotation office:name="owc-2">');
    const secondParagraph = contentXml.indexOf('Second paragraph');
    const endSpan = contentXml.indexOf('<office:annotation-end office:name="owc-2"/>');
    expect(openSpan).toBeGreaterThanOrEqual(0);
    expect(secondParagraph).toBeGreaterThan(openSpan);
    expect(endSpan).toBeGreaterThan(secondParagraph);
  });

  it('reads OpenDocument comments back with author, date and quote', async () => {
    const imported = await importOdtBuffer(
      toArrayBuffer(await exportOdtBytes('Comments', commentDoc(), commentDocComments())),
      'comments.odt',
    );

    expect(imported.html).toContain('<mark class="ow-comment-mark"');
    const byAuthor = new Map(imported.comments.map((c) => [c.author, c]));
    const ada = byAuthor.get('Ada Lovelace');
    const grace = byAuthor.get('Grace Hopper');
    const kim = byAuthor.get('Kim Trail');

    expect(ada?.text).toBe('Tighten the phrasing here.');
    expect(ada?.createdAt).toBe(OPEN);
    // OpenDocument has no threading: the reply travels as its own comment.
    expect(grace?.text).toBe('Agreed, the tightened sentence reads better.');
    expect(grace?.parentId).toBeUndefined();
    expect(grace?.resolved).toBe(false);
    expect(ada?.quote).toBe('with a flagged phrase');
    expect(grace?.quote).toBe('its own flagged text');
    // The range over both paragraphs names all the text it spans.
    expect(kim?.quote).toBe(
      'with a flagged phrase and a reply on it. Second paragraph keeps its own flagged text',
    );
  });
});
