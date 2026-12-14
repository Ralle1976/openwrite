import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
const WORD_NAMESPACE = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
/** A Word file whose paragraphs follow named styles, and a table of them. */
async function styledWordFile(styles: string, paragraphs: string): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(
    toArrayBuffer(await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], DEFAULT_PAGE_SETUP)),
  );
  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${WORD_NAMESPACE}">${styles}</w:styles>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${WORD_NAMESPACE}">
  <w:body>
    ${paragraphs}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
  </w:body>
</w:document>`,
  );
  return toArrayBuffer(await zip.generateAsync({ type: 'uint8array' }));
}
function paragraph(pPr: string, text: string, rPr = ''): string {
  const run = `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${run}</w:p>`;
}
describe('the named styles of a Word file', () => {
  it('carries the typography of a style into the paragraphs that follow it', async () => {
    const file = await styledWordFile(
      `<w:style w:type="paragraph" w:styleId="Fancy"><w:name w:val="Fancy"/>` +
        `<w:pPr><w:jc w:val="center"/></w:pPr>` +
        `<w:rPr><w:color w:val="4472C4"/></w:rPr></w:style>`,
      paragraph('<w:pStyle w:val="Fancy"/>', 'Styled text') + paragraph('', 'Plain text'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('text-align: center');
    expect(html).toContain('color: #4472c4');
    expect(html).toContain('<p>Plain text</p>');
  });
  it('resolves a basedOn chain, the style nearer the paragraph winning', async () => {
    const file = await styledWordFile(
      `<w:style w:type="paragraph" w:styleId="QuoteLike"><w:name w:val="QuoteLike"/>` +
        `<w:pPr><w:jc w:val="right"/></w:pPr>` +
        `<w:rPr><w:color w:val="FF0000"/></w:rPr></w:style>` +
        `<w:style w:type="paragraph" w:styleId="DeepQuote"><w:name w:val="DeepQuote"/>` +
        `<w:basedOn w:val="QuoteLike"/>` +
        `<w:rPr><w:sz w:val="24"/><w:color w:val="00FF00"/></w:rPr></w:style>`,
      paragraph('<w:pStyle w:val="DeepQuote"/>', 'Deep quote'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('text-align: right');
    expect(html).toContain('color: #00ff00');
    expect(html).not.toContain('color: #ff0000');
    expect(html).toContain('font-size: 12pt');
  });
  it('keeps what the paragraph and its runs carry directly above the style', async () => {
    const file = await styledWordFile(
      `<w:style w:type="paragraph" w:styleId="Fancy"><w:name w:val="Fancy"/>` +
        `<w:pPr><w:jc w:val="center"/></w:pPr>` +
        `<w:rPr><w:color w:val="FF0000"/></w:rPr></w:style>`,
      paragraph('<w:pStyle w:val="Fancy"/><w:jc w:val="left"/>', 'Direct', '<w:color w:val="00FF00"/>'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('text-align: left');
    expect(html).toContain('color: #00ff00');
    expect(html).not.toContain('color: #ff0000');
  });
  it('gives a heading of a localized file its structure from the outline level', async () => {
    const file = await styledWordFile(
      `<w:style w:type="paragraph" w:styleId="berschrift2"><w:name w:val="berschrift 2"/>` +
      `<w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>`,
      paragraph('<w:pStyle w:val="berschrift2"/>', 'Headed'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<h2>Headed</h2>');
  });
  it('gives a run its character style, the run itself winning', async () => {
    const file = await styledWordFile(
      `<w:style w:type="character" w:styleId="FancyChar"><w:name w:val="FancyChar"/>` +
        `<w:rPr><w:color w:val="7030A0"/></w:rPr></w:style>` +
        `<w:style w:type="paragraph" w:styleId="Tealish"><w:name w:val="Tealish"/>` +
        `<w:rPr><w:color w:val="008080"/></w:rPr></w:style>`,
      paragraph('<w:pStyle w:val="Tealish"/>', 'Purple', '<w:rStyle w:val="FancyChar"/>') +
        paragraph(
          '<w:pStyle w:val="Tealish"/>',
          'PurpleGreen',
          '<w:rStyle w:val="FancyChar"/><w:color w:val="00FF00"/>',
        ),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('color: #7030a0');
    expect(html).toContain('color: #00ff00');
    expect(html).not.toContain('color: #008080');
  });
  it('leaves a file without usable styles as it is', async () => {
    const file = await styledWordFile(
      '<w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>',
      paragraph('', 'First') + paragraph('', 'Second'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<p>First</p>');
    expect(html).toContain('<p>Second</p>');
  });
  it('gives a paragraph without a style the default style of the file', async () => {
    const file = await styledWordFile(
      `<w:style w:type="paragraph" w:styleId="Normal" w:default="1"><w:name w:val="Normal"/><w:rPr><w:sz w:val="28"/></w:rPr></w:style>`,
      paragraph('', 'Defaulted'),
    );
    const { html } = await importDocxBuffer(file);
    // The default style sits under the paragraph, so its typography shows
    // even where the paragraph names no style of its own.
    expect(html).toContain('font-size: 14pt');
  });
});
