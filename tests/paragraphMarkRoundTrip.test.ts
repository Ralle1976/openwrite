import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { prepareDocxChanges } from '../src/core/docxChanges';
import type { TipTapNode } from '../src/types/document';
import {
  AUTHOR,
  DATE,
  markedHeading,
  markedParagraph,
  plainParagraph,
  toArrayBuffer,
} from './helpers/paragraphMarkFixtures';

describe('Absatzmarken überleben den Word-Rundtrip (AT-E26)', () => {
  /** A minimal styles part around the styles a test names by id and name. */
  function stylesXmlWith(entries: Array<[id: string, name: string]>): string {
    const definitions = entries
      .map(
        ([id, name]) =>
          `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/></w:style>`,
      )
      .join('');
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      definitions +
      '</w:styles>'
    );
  }

  it('reads the inserted break back from its own Word file', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'insertion', 'c-ins1'), plainParagraph('Second')],
    };
    const { html } = await importDocxBuffer(toArrayBuffer(await exportDocxBytes('Marks', doc)));

    expect(html).toContain('data-mark-kind="insertion"');
    expect(html).toContain('data-mark-author="Ada"');
    expect(html).toContain('data-mark-date="2026-12-07T10:00:00.000Z"');
    // The mark rides on the left paragraph only.
    expect(html.indexOf('data-mark-kind')).toBeLessThan(html.indexOf('Second'));
    expect(html.match(/data-mark-kind/g)).toHaveLength(1);
  });

  it('reads the deleted break back and keeps both paragraphs', async () => {
    // The mark of a deleted break rides on the left paragraph, like the
    // editor records it — the boundary behind that paragraph is deleted.
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedParagraph('First', 'deletion', 'c-del1'), plainParagraph('Second')],
    };
    const { html } = await importDocxBuffer(toArrayBuffer(await exportDocxBytes('Marks', doc)));

    expect(html).toContain('data-mark-kind="deletion"');
    expect(html).toContain('First');
    expect(html).toContain('Second');
  });

  it('reads a paragraph mark and an inline change of the same paragraph together', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: {
            markChangeKind: 'insertion',
            markChangeId: 'c-ins1',
            markChangeAuthor: AUTHOR,
            markChangeDate: DATE,
          },
          content: [
            { type: 'text', text: 'kept ' },
            {
              type: 'text',
              text: 'added',
              marks: [{ type: 'insertion', attrs: { changeId: 'c-i1', author: AUTHOR, date: DATE } }],
            },
          ],
        },
        plainParagraph('Second'),
      ],
    };

    // Before the reader sees the file, the preparation must have taken the
    // self-closing revisions out of the run properties — a self-closing
    // `<w:ins/>` is misread as an opening tag otherwise and swallows the runs
    // of the next change.
    const bytes = await exportDocxBytes('Marks', doc);
    const prepared = await prepareDocxChanges(toArrayBuffer(bytes));
    expect(prepared).not.toBeNull();
    const preparedZip = await JSZip.loadAsync(prepared!.buffer);
    const preparedXml = await preparedZip.file('word/document.xml')!.async('string');
    expect(preparedXml).not.toMatch(/<w:rPr>[^<]*<w:(ins|del)\b[^>]*\/>/);
    expect(prepared!.styleMap.join('\n')).toContain("p[style-name='ow_");
    const stylesXml = await preparedZip.file('word/styles.xml')!.async('string');
    expect(stylesXml).toContain('w:type="paragraph"');

    const { html } = await importDocxBuffer(toArrayBuffer(bytes));
    expect(html).toContain('<ins');
    expect(html).toContain('data-mark-kind="insertion"');
    // The runs after the mark revision survive — a corrupted preparation
    // would swallow them into the paragraph mark.
    expect(html).toContain('kept');
    expect(html).toContain('>added</ins>');
    expect(html).toContain('Second');
  });

  it('prefers the paragraph mark when the paragraph already carries a style', async () => {
    const bytes = await exportDocxBytes('Marks', {
      type: 'doc',
      content: [markedParagraph('First', 'deletion', 'c-del1'), plainParagraph('Second')],
    });
    // A Word file the mark sits in a styled paragraph: the preparation gives
    // the mark the paragraph style, and the mark wins over the style.
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    let documentXml = await zip.file('word/document.xml')!.async('string');
    documentXml = documentXml.replace(/<w:pPr>/, '<w:pPr><w:pStyle w:val="MyQuote"/>');
    zip.file('word/document.xml', documentXml);
    const patched = await zip.generateAsync({ type: 'uint8array' });

    const { html } = await importDocxBuffer(toArrayBuffer(patched));
    expect(html).toContain('data-mark-kind="deletion"');
  });

  it('reads a heading mark back onto the heading it belongs to', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [markedHeading('Title', 'deletion', 'c-del1'), plainParagraph('Second')],
    };
    const { html } = await importDocxBuffer(toArrayBuffer(await exportDocxBytes('Marks', doc)));

    expect(html).toContain('<h1 data-mark-kind="deletion"');
    expect(html).toContain('data-mark-author="Ada"');
    expect(html).toContain('Title');
    expect(html).toContain('Second');
  });

  it('keeps the heading style beside the mark in the prepared file', async () => {
    const bytes = await exportDocxBytes('Marks', {
      type: 'doc',
      content: [markedHeading('Title', 'insertion', 'c-ins1'), plainParagraph('Second')],
    });
    const prepared = await prepareDocxChanges(toArrayBuffer(bytes));
    expect(prepared).not.toBeNull();

    const zip = await JSZip.loadAsync(prepared!.buffer);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    // The mark takes the paragraph style over, as before…
    expect(documentXml).toContain('<w:pStyle w:val="ow_inspm_1"/>');
    // …but the rule the reader gets builds the heading the style named.
    const rule = prepared!.styleMap.find((line) => line.includes("ow_inspm_1"));
    expect(rule).toContain("=> h1[");
    expect(rule).toContain("data-mark-kind='insertion'");
  });

  it('maps a marked quote into the blockquote its style names', async () => {
    const bytes = await exportDocxBytes('Marks', {
      type: 'doc',
      content: [markedParagraph('First', 'deletion', 'c-del1'), plainParagraph('Second')],
    });
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    let documentXml = await zip.file('word/document.xml')!.async('string');
    documentXml = documentXml.replace(/<w:pPr>/, '<w:pPr><w:pStyle w:val="Quote"/>');
    zip.file('word/document.xml', documentXml);

    const { html } = await importDocxBuffer(
      toArrayBuffer(await zip.generateAsync({ type: 'uint8array' })),
    );
    expect(html).toContain('<blockquote>');
    expect(html).toContain('data-mark-kind="deletion"');
  });

  it('keeps the heading of a file that names its built-in styles in German', async () => {
    // German Word builds give the built-in styles ids in their own language
    // (`berschrift1`) and keep the name the reader matches in English
    // (`heading 1`). The mark rule must read the name beside the id — the id
    // alone turns a reviewed heading into an ordinary paragraph.
    const bytes = await exportDocxBytes('Marks', {
      type: 'doc',
      content: [markedHeading('Title', 'deletion', 'c-del1'), plainParagraph('Second')],
    });
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    let documentXml = await zip.file('word/document.xml')!.async('string');
    documentXml = documentXml.replace(/<w:pPr>/, '<w:pPr><w:pStyle w:val="berschrift1"/>');
    zip.file('word/document.xml', documentXml);
    zip.file('word/styles.xml', stylesXmlWith([['berschrift1', 'heading 1']]));

    const { html } = await importDocxBuffer(
      toArrayBuffer(await zip.generateAsync({ type: 'uint8array' })),
    );
    expect(html).toContain('<h1 data-mark-kind="deletion"');
    expect(html).toContain('Title');
    expect(html).toContain('Second');
  });

  it('keeps a heading whose name the reader does not know a heading by its outline level', async () => {
    // A producer's own style names mean nothing to the reader: a heading that
    // is neither a built-in by id nor by name still carries an outline level,
    // and that level is the strongest signal — the mark rides onto the
    // heading the level resolves to instead of sinking to a paragraph.
    const bytes = await exportDocxBytes('Marks', {
      type: 'doc',
      content: [markedHeading('Title', 'deletion', 'c-del1'), plainParagraph('Second')],
    });
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    let documentXml = await zip.file('word/document.xml')!.async('string');
    documentXml = documentXml.replace(/<w:pPr>/, '<w:pPr><w:pStyle w:val="KapitelUeberschrift"/>');
    zip.file('word/document.xml', documentXml);
    zip.file(
      'word/styles.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:style w:type="paragraph" w:styleId="KapitelUeberschrift"><w:name w:val="Chapter Head"/>' +
        '<w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>' +
        '</w:styles>',
    );

    const { html } = await importDocxBuffer(
      toArrayBuffer(await zip.generateAsync({ type: 'uint8array' })),
    );
    expect(html).toContain('<h2 data-mark-kind="deletion"');
    expect(html).toContain('Title');
    expect(html).toContain('Second');
  });

  it('maps a marked quote by the name the styles part gives it', async () => {
    // The id of the quote style is a producer's word — the name is what the
    // reader's rules match, and the mark rule follows the name.
    const bytes = await exportDocxBytes('Marks', {
      type: 'doc',
      content: [markedParagraph('First', 'deletion', 'c-del1'), plainParagraph('Second')],
    });
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    let documentXml = await zip.file('word/document.xml')!.async('string');
    documentXml = documentXml.replace(/<w:pPr>/, '<w:pPr><w:pStyle w:val="Zitat"/>');
    zip.file('word/document.xml', documentXml);
    zip.file('word/styles.xml', stylesXmlWith([['Zitat', 'quote']]));

    const { html } = await importDocxBuffer(
      toArrayBuffer(await zip.generateAsync({ type: 'uint8array' })),
    );
    expect(html).toContain('<blockquote>');
    expect(html).toContain('data-mark-kind="deletion"');
  });
});
