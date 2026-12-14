import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import type { TipTapNode } from '../src/types/document';
import { AUTHOR, DATE, markedHeading, markedParagraph, plainParagraph, toArrayBuffer } from './helpers/paragraphMarkFixtures';

/** A minimal OpenDocument file around a hand-written content.xml. */
async function odtFromContentXml(contentXml: string): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('content.xml', contentXml);
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  return toArrayBuffer(bytes);
}

const ODF_HEAD =
  '<?xml version="1.0" encoding="UTF-8"?>' +
  '<office:document-content ' +
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" ' +
  'xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.2">';

function changeRegion(
  id: string,
  kind: 'insertion' | 'deletion',
  author = AUTHOR,
  deletedContent = '',
): string {
  const content = deletedContent ? `<text:p>${deletedContent}</text:p>` : '';
  return (
    `<text:changed-region text:id="${id}">` +
    `<text:${kind}>` +
    '<office:change-info>' +
    `<dc:creator>${author}</dc:creator>` +
    `<dc:date>${DATE}</dc:date>` +
    '</office:change-info>' +
    `${content}` +
    `</text:${kind}>` +
    '</text:changed-region>'
  );
}

describe('Absatzmarken überleben den OpenDocument-Rundtrip (AT-E26)', () => {
  it('writes the tracked changes where the ODF reader looks for them', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'insertion', 'c-ins1'), plainParagraph('Second')],
    };
    const zip = await JSZip.loadAsync(toArrayBuffer(await exportOdtBytes('Marks', doc)));
    const contentXml = await zip.file('content.xml')!.async('string');

    const textStart = contentXml.indexOf('<office:text>');
    const trackedStart = contentXml.indexOf('<text:tracked-changes>');
    expect(trackedStart).toBeGreaterThan(textStart);
    // The regions come before the first paragraph — the position the suite reads.
    const paragraphStart = contentXml.indexOf('<text:p');
    expect(trackedStart).toBeLessThan(paragraphStart);
    // And nothing dangles behind the body text.
    expect(contentXml.indexOf('<text:tracked-changes', paragraphStart)).toBe(-1);
  });

  it('writes the boundary pair of an inserted break across the two paragraphs', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'insertion', 'c-ins1'), plainParagraph('Second')],
    };
    const zip = await JSZip.loadAsync(toArrayBuffer(await exportOdtBytes('Marks', doc)));
    const contentXml = await zip.file('content.xml')!.async('string');

    expect(contentXml).toContain(
      '>First<text:change-start text:change-id="ct1"/></text:p>',
    );
    expect(contentXml).toContain(
      '<text:p text:style-name="Text_20_body"><text:change-end text:change-id="ct1"/>Second</text:p>',
    );
    expect(contentXml).toContain('<text:insertion>');
    expect(contentXml).toContain('<dc:creator>Ada</dc:creator>');
  });

  it('writes the boundary pair of a deleted break with a deletion region', async () => {
    // The mark of a deleted break rides on the left paragraph, like the
    // editor records it.
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'deletion', 'c-del1'), plainParagraph('Second')],
    };
    const zip = await JSZip.loadAsync(toArrayBuffer(await exportOdtBytes('Marks', doc)));
    const contentXml = await zip.file('content.xml')!.async('string');

    expect(contentXml).toContain('>First<text:change-start text:change-id="ct1"/></text:p>');
    expect(contentXml).toContain('<text:deletion>');
  });

  it('leaves the last paragraph alone — a break at the end of the file has no pair', async () => {
    // The mark sits on the last paragraph and describes the boundary behind
    // it; the pair form has no second side, so the file carries no marker.
    const single: TipTapNode = { type: 'doc', content: [markedParagraph('Only', 'deletion', 'c-del1')] };
    const zip = await JSZip.loadAsync(toArrayBuffer(await exportOdtBytes('Marks', single)));
    const contentXml = await zip.file('content.xml')!.async('string');
    expect(contentXml).not.toContain('text:change-start');
    expect(contentXml).not.toContain('text:tracked-changes');
    expect(contentXml).toContain('Only');
  });

  it('reads its own exported pair back onto the paragraph', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'insertion', 'c-ins1'), plainParagraph('Second')],
    };
    const { html } = await importOdtBuffer(toArrayBuffer(await exportOdtBytes('Marks', doc)));

    expect(html).toContain('<p data-mark-kind="insertion" data-mark-change-id="ct1" data-mark-author="Ada"');
    expect(html).toContain('data-mark-date="2026-12-07T10:00:00.000Z"');
    expect(html.indexOf('data-mark-kind')).toBeLessThan(html.indexOf('Second'));
    expect(html.match(/data-mark-kind/g)).toHaveLength(1);
  });

  it('reads the pair of a deleted break back and keeps both paragraphs', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'deletion', 'c-del1'), plainParagraph('Second')],
    };
    const { html } = await importOdtBuffer(toArrayBuffer(await exportOdtBytes('Marks', doc)));

    expect(html).toContain('data-mark-kind="deletion"');
    expect(html).toContain('First');
    expect(html).toContain('Second');
  });

  it('reads the merged form LibreOffice writes for a deleted break', async () => {
    // Writer merges the two paragraphs and leaves the marker at the join;
    // the emptied paragraphs of the deleted break travel in the region.
    const contentXml =
      ODF_HEAD +
      '<office:body><office:text>' +
      '<text:tracked-changes>' +
      changeRegion('ct7', 'deletion', AUTHOR, '') +
      '</text:tracked-changes>' +
      '<text:p>Third<text:change text:change-id="ct7"/>Fourth</text:p>' +
      '</office:text></office:body></office:document-content>';

    const { html } = await importOdtBuffer(await odtFromContentXml(contentXml));
    expect(html).toContain('<p data-mark-kind="deletion" data-mark-change-id="ct7" data-mark-author="Ada"');
    expect(html).toContain('Third');
    expect(html).toContain('Fourth');
    // The mark rides on the left side: its attributes open the paragraph,
    // then come Third and the untouched Fourth in a paragraph of its own.
    expect(html.indexOf('data-mark-kind')).toBeLessThan(html.indexOf('Third'));
    expect(html.indexOf('Third')).toBeLessThan(html.indexOf('Fourth'));
  });

  it('reads the boundary pair from a file that keeps the regions behind the body', async () => {
    // The position the exporter used before the ODF position fix — old files
    // of this product keep working.
    const contentXml =
      ODF_HEAD +
      '<office:body><office:text>' +
      '<text:p>First<text:change-start text:change-id="ct2"/></text:p>' +
      '<text:p><text:change-end text:change-id="ct2"/>Second</text:p>' +
      '</office:text>' +
      '<text:tracked-changes>' +
      changeRegion('ct2', 'insertion') +
      '</text:tracked-changes>' +
      '</office:body></office:document-content>';

    const { html } = await importOdtBuffer(await odtFromContentXml(contentXml));
    expect(html).toContain('data-mark-kind="insertion"');
    expect(html).toContain('data-mark-change-id="ct2"');
  });

  it('reads chained breaks and gives every one its own region', async () => {
    const contentXml =
      ODF_HEAD +
      '<office:body><office:text>' +
      '<text:tracked-changes>' +
      changeRegion('ct1', 'insertion') +
      changeRegion('ct2', 'deletion') +
      '</text:tracked-changes>' +
      '<text:p>A<text:change-start text:change-id="ct1"/></text:p>' +
      '<text:p><text:change-end text:change-id="ct1"/>B<text:change-start text:change-id="ct2"/></text:p>' +
      '<text:p><text:change-end text:change-id="ct2"/>C</text:p>' +
      '</office:text></office:body></office:document-content>';

    const { html } = await importOdtBuffer(await odtFromContentXml(contentXml));
    expect(html).toContain('data-mark-change-id="ct1"');
    expect(html).toContain('data-mark-change-id="ct2"');
    expect(html).toContain('data-mark-kind="insertion"');
    expect(html).toContain('data-mark-kind="deletion"');
    expect(html.match(/data-mark-kind/g)).toHaveLength(2);
  });

  it('keeps empty paragraphs at a marked boundary', async () => {
    const contentXml =
      ODF_HEAD +
      '<office:body><office:text>' +
      '<text:tracked-changes>' +
      changeRegion('ct3', 'insertion') +
      '</text:tracked-changes>' +
      '<text:p><text:change-start text:change-id="ct3"/></text:p>' +
      '<text:p><text:change-end text:change-id="ct3"/>Second</text:p>' +
      '</office:text></office:body></office:document-content>';

    const { html } = await importOdtBuffer(await odtFromContentXml(contentXml));
    expect(html).toContain('data-mark-kind="insertion"');
    expect(html).toContain('Second');
  });

  it('ignores the marker of a deletion that took text with it', async () => {
    // An inline deletion carries the deleted words in the region; taking the
    // marker for a paragraph break would tear the sentence apart.
    const contentXml =
      ODF_HEAD +
      '<office:body><office:text>' +
      '<text:tracked-changes>' +
      changeRegion('ct9', 'deletion', AUTHOR, 'gone') +
      '</text:tracked-changes>' +
      '<text:p>Word<text:change text:change-id="ct9"/>rest</text:p>' +
      '</office:text></office:body></office:document-content>';

    const { html } = await importOdtBuffer(await odtFromContentXml(contentXml));
    expect(html).not.toContain('data-mark-kind');
    expect(html).toContain('Word');
    expect(html).toContain('rest');
  });

  it('escapes the author of a region into the attributes', async () => {
    const contentXml =
      ODF_HEAD +
      '<office:body><office:text>' +
      '<text:tracked-changes>' +
      changeRegion('ct4', 'insertion', 'Ada &amp; Ben &lt;lead&gt;') +
      '</text:tracked-changes>' +
      '<text:p>First<text:change-start text:change-id="ct4"/></text:p>' +
      '<text:p><text:change-end text:change-id="ct4"/>Second</text:p>' +
      '</office:text></office:body></office:document-content>';

    const { html } = await importOdtBuffer(await odtFromContentXml(contentXml));
    expect(html).toContain('data-mark-author="Ada &amp; Ben &lt;lead&gt;"');
  });

  it('exports the same document with the same bytes twice', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'insertion', 'c-ins1'), plainParagraph('Second')],
    };
    const first = await exportOdtBytes('Marks', doc);
    const second = await exportOdtBytes('Marks', doc);
    expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
  });

  it('carries the mark of a heading across the round trip', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedHeading('Title', 'insertion', 'c-ins1'), plainParagraph('Second')],
    };
    const bytes = await exportOdtBytes('Marks', doc);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const contentXml = await zip.file('content.xml')!.async('string');

    expect(contentXml).toContain(
      '>Title<text:change-start text:change-id="ct1"/></text:h>',
    );
    expect(contentXml).toContain('<text:change-end text:change-id="ct1"/>Second');

    const { html } = await importOdtBuffer(toArrayBuffer(bytes));
    expect(html).toContain('<h1 data-mark-kind="insertion"');
    expect(html).toContain('Second');
  });
});
