import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';

const WORD_NAMESPACE = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** A Word file whose paragraphs carry what the test writes into them. */
async function wordFile(paragraphs: string, styles = ''): Promise<ArrayBuffer> {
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

function paragraph(pPr: string, text: string): string {
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
}

describe('the outline level a paragraph carries directly', () => {
  it('makes the heading of a paragraph that carries its level without a style', async () => {
    const file = await wordFile(
      paragraph('<w:outlineLvl w:val="0"/>', 'Direct level') + paragraph('', 'Plain text'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<h1>Direct level</h1>');
    expect(html).toContain('<p>Plain text</p>');
  });

  it('maps the level onto the headings the editor carries', async () => {
    const file = await wordFile(
      paragraph('<w:outlineLvl w:val="2"/>', 'Third') + paragraph('<w:outlineLvl w:val="4"/>', 'Fifth'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<h3>Third</h3>');
    expect(html).toContain('<h5>Fifth</h5>');
  });

  it('keeps a level outside the headings of the editor a paragraph', async () => {
    const file = await wordFile(paragraph('<w:outlineLvl w:val="6"/>', 'Too deep'));
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<p>Too deep</p>');
    expect(html).not.toContain('Too deep</h');
  });

  it('takes the level of a paragraph whose style carries none', async () => {
    const file = await wordFile(
      paragraph('<w:pStyle w:val="Fancy"/><w:outlineLvl w:val="1"/>', 'Fancied'),
      `<w:style w:type="paragraph" w:styleId="Fancy"><w:name w:val="Fancy"/></w:style>`,
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<h2>Fancied</h2>');
  });

  it('lets the level the paragraph carries win over the heading its style makes', async () => {
    const file = await wordFile(
      paragraph('<w:pStyle w:val="Fancy"/><w:outlineLvl w:val="0"/>', 'Promoted'),
      `<w:style w:type="paragraph" w:styleId="Fancy"><w:name w:val="Fancy"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>`,
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<h1>Promoted</h1>');
    expect(html).not.toContain('<h2>Promoted</h2>');
  });

  it('keeps the heading its style makes while the paragraph carries no level of its own', async () => {
    const file = await wordFile(
      paragraph('<w:pStyle w:val="Fancy"/>', 'Styled only'),
      `<w:style w:type="paragraph" w:styleId="Fancy"><w:name w:val="Fancy"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>`,
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<h2>Styled only</h2>');
    expect(html).not.toContain('<h1>Styled only</h1>');
  });

  it('keeps the heading its style makes when the direct level names no heading of the editor', async () => {
    const file = await wordFile(
      paragraph('<w:pStyle w:val="Fancy"/><w:outlineLvl w:val="6"/>', 'Too deep'),
      `<w:style w:type="paragraph" w:styleId="Fancy"><w:name w:val="Fancy"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style>`,
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<h2>Too deep</h2>');
  });

  it('keeps a quote a quote', async () => {
    const file = await wordFile(
      paragraph('<w:pStyle w:val="MyQuote"/><w:outlineLvl w:val="0"/>', 'Quoted'),
      `<w:style w:type="paragraph" w:styleId="MyQuote"><w:name w:val="Quote"/></w:style>`,
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<blockquote>');
    expect(html).not.toContain('<h1>Quoted');
  });

  it('reads the level on the paragraph that carries it when two share their text', async () => {
    const file = await wordFile(
      paragraph('', 'Same') + paragraph('<w:outlineLvl w:val="0"/>', 'Same'),
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<p>Same</p><h1>Same</h1>');
  });

  it('leaves an empty paragraph without a heading', async () => {
    const file = await wordFile(
      '<w:p><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:p>',
    );
    const { html } = await importDocxBuffer(file);
    expect(html).toContain('<p></p>');
    expect(html).not.toContain('<h1');
  });
});
