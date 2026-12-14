import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { cutImportedBand, importedBand, splitBandHalves } from '../src/core/headerFooterImport';
import type { PageSetup } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const SETUP: PageSetup = {
  ...DEFAULT_PAGE_SETUP,
  pageSize: 'A4',
  orientation: 'portrait',
  marginsMm: { top: 18, right: 20, bottom: 18, left: 20 },
  header: { enabled: true, left: '{title}', right: '{size}' },
  footer: { enabled: true, left: 'OpenWrite', right: 'Page {page} of {total}' },
};

/** The Word fields of a band: the page number as a field that spans runs. */
function wordHeaderXml(left: string, right: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:r><w:t xml:space="preserve">${left}</w:t></w:r>
    <w:r><w:tab/></w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve">PAGE</w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:t>1</w:t></w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
    <w:r><w:t xml:space="preserve"> ${right}</w:t></w:r>
  </w:p>
</w:hdr>`;
}

/** Rebuild an exported .docx with the parts a Word file carries. */
async function buildWordLikeDocx(options: {
  documentXml?: string;
  headerXml?: string;
  footerXml?: string;
  relsXml?: string;
  coreXml?: string;
}): Promise<ArrayBuffer> {
  const bytes = await exportDocxBytes('Architecture Brief', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
  const zip = await JSZip.loadAsync(toArrayBuffer(bytes));

  if (options.documentXml !== undefined) zip.file('word/document.xml', options.documentXml);
  if (options.headerXml !== undefined) zip.file('word/header1.xml', options.headerXml);
  if (options.footerXml !== undefined) zip.file('word/footer1.xml', options.footerXml);
  if (options.relsXml !== undefined) zip.file('word/_rels/document.xml.rels', options.relsXml);
  if (options.coreXml !== undefined) zip.file('docProps/core.xml', options.coreXml);

  const out = await zip.generateAsync({ type: 'uint8array' });
  return toArrayBuffer(out);
}

/** The body of a Word document with the section properties of the file. */
function wordDocumentXml(sectPr: string, paragraphs = 2): string {
  const body = Array.from(
    { length: paragraphs },
    (_value, index) => `<w:p><w:r><w:t>Absatz ${index + 1}</w:t></w:r></w:p>`,
  ).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${body}${sectPr}</w:body>
</w:document>`;
}

describe('The page setup of an imported file (AT-F20)', () => {
  it('takes over the paper, the margins and the bands of an exported .docx', async () => {
    const bytes = await exportDocxBytes('My Report', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(pageSetup?.pageSize).toBe('A4');
    expect(pageSetup?.orientation).toBe('portrait');
    expect(pageSetup?.marginsMm).toEqual({ top: 18, right: 20, bottom: 18, left: 20 });
    expect(pageSetup?.header.enabled).toBe(true);
    expect(pageSetup?.header.left).toBe('My Report');
    expect(pageSetup?.header.right).toBe('A4');
    expect(pageSetup?.footer.enabled).toBe(true);
    expect(pageSetup?.footer.left).toBe('OpenWrite');
    // The page number stays a field: it has to show the page it is on.
    expect(pageSetup?.footer.right).toBe('Page {page} of {total}');
  });

  it('takes over the paper, the margins and the bands of an exported .odt', async () => {
    const bytes = await exportOdtBytes('My Report', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const imported = await importOdtBuffer(toArrayBuffer(bytes));

    expect(imported.pageSetup?.pageSize).toBe('A4');
    expect(imported.pageSetup?.orientation).toBe('portrait');
    expect(imported.pageSetup?.marginsMm).toEqual({ top: 18, right: 20, bottom: 18, left: 20 });
    expect(imported.pageSetup?.header.enabled).toBe(true);
    expect(imported.pageSetup?.header.left).toBe('My Report');
    expect(imported.pageSetup?.header.right).toBe('A4');
    expect(imported.pageSetup?.footer.enabled).toBe(true);
    expect(imported.pageSetup?.footer.left).toBe('OpenWrite');
    expect(imported.pageSetup?.footer.right).toBe('Page {page} of {total}');
  });

  it('reads the paper and the margins of a Word file', async () => {
    const buffer = await buildWordLikeDocx({
      documentXml: wordDocumentXml(
        `<w:sectPr>
          <w:pgSz w:w="12240" w:h="15840" w:orient="landscape"/>
          <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
        </w:sectPr>`,
      ),
    });
    const { pageSetup } = await importDocxBuffer(buffer);

    expect(pageSetup?.pageSize).toBe('Letter');
    expect(pageSetup?.orientation).toBe('landscape');
    expect(pageSetup?.marginsMm).toEqual({ top: 25, right: 25, bottom: 25, left: 25 });
  });

  it('reads the title of the file instead of the name of the file', async () => {
    const bytes = await exportDocxBytes('Architecture Brief', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { title } = await importDocxBuffer(toArrayBuffer(bytes));
    expect(title).toBe('Architecture Brief');
  });

  it('keeps the page number of a Word field alive as a token', async () => {
    const buffer = await buildWordLikeDocx({
      documentXml: wordDocumentXml(
        `<w:sectPr>
          <w:headerReference w:type="default" r:id="rId6" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
          <w:pgSz w:w="11906" w:h="16838" w:orient="portrait"/>
        </w:sectPr>`,
      ),
      headerXml: wordHeaderXml('Muster GmbH', 'von 3'),
      relsXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
          <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
        </Relationships>`,
    });
    const { pageSetup, losses } = await importDocxBuffer(buffer);

    expect(pageSetup?.header.enabled).toBe(true);
    expect(pageSetup?.header.left).toBe('Muster GmbH');
    expect(pageSetup?.header.right).toBe('{page} von 3');
    expect(losses).toEqual([]);
  });

  it('names the parts of a Word file that do not fit', async () => {
    const buffer = await buildWordLikeDocx({
      documentXml: wordDocumentXml(
        `<w:sectPr>
          <w:headerReference w:type="first" r:id="rId6" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
          <w:pgSz w:w="12240" w:h="20160" w:orient="portrait"/>
          <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:gutter="720"/>
        </w:sectPr>`,
      ),
      relsXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
          <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
        </Relationships>`,
    });
    const { losses } = await importDocxBuffer(buffer);

    // Two findings of the same kind name the same thing once.
    expect([...losses].sort()).toEqual(['firstPageBand', 'pageSetupDetails', 'paperSize']);
  });

  it('carries the tracked changes of a band as records instead of accepting them in silence', async () => {
    const buffer = await buildWordLikeDocx({
      documentXml: wordDocumentXml(
        `<w:sectPr>
          <w:headerReference w:type="default" r:id="rId5" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
          <w:pgSz w:w="11906" w:h="16838" w:orient="portrait"/>
        </w:sectPr>`,
      ),
      relsXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
          <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
        </Relationships>`,
      headerXml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:r><w:t xml:space="preserve">Chapter </w:t></w:r>
    <w:ins w:id="1" w:author="Reviewer" w:date="2026-12-08T10:00:00Z"><w:r><w:t>three</w:t></w:r></w:ins>
    <w:del w:id="2" w:author="Reviewer" w:date="2026-12-08T10:00:00Z"><w:r><w:delText>two</w:delText></w:r></w:del>
  </w:p>
</w:hdr>`,
    });
    const { pageSetup, losses } = await importDocxBuffer(buffer);

    // The band carries the changes as its own records: the deletion keeps its
    // text inline, the insertion is beside it, and nothing is accepted in
    // silence any more.
    expect(pageSetup?.header.left).toBe('Chapter threetwo');
    const revisions = pageSetup?.header.revisions?.left ?? [];
    expect(revisions).toHaveLength(2);
    expect(revisions[0]).toMatchObject({
      kind: 'insertion',
      author: 'Reviewer',
      date: '2026-12-08T10:00:00Z',
      start: 8,
      end: 13,
    });
    expect(revisions[1]).toMatchObject({
      kind: 'deletion',
      author: 'Reviewer',
      date: '2026-12-08T10:00:00Z',
      start: 13,
      end: 16,
    });
    expect(losses).toEqual([]);
  });

  it('survives a file whose relations or band parts are missing', async () => {
    const buffer = await buildWordLikeDocx({
      documentXml: wordDocumentXml(
        `<w:sectPr>
          <w:headerReference w:type="default" r:id="rId99" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
          <w:pgSz w:w="11906" w:h="16838" w:orient="portrait"/>
        </w:sectPr>`,
      ),
    });
    const { html, pageSetup } = await importDocxBuffer(buffer);

    expect(html).toContain('Absatz 1');
    // The band of the file is gone, so the editor keeps the band it has.
    expect(pageSetup?.header.enabled).toBe(false);
    expect(pageSetup?.pageSize).toBe('A4');
  });
});

describe('The rules of an imported band', () => {
  it('splits a band at its first tab and turns the rest into spaces', () => {
    expect(splitBandHalves('Links\tMitte\tRechts')).toEqual({
      left: 'Links',
      right: 'Mitte Rechts',
    });
    expect(splitBandHalves('Nur links')).toEqual({ left: 'Nur links', right: '' });
  });

  it('switches a band off when the file carries no text', () => {
    expect(importedBand(undefined).enabled).toBe(false);
    expect(importedBand('   ').enabled).toBe(false);
    expect(importedBand('Text').enabled).toBe(true);
  });

  it('cuts a long band without breaking a token', () => {
    const long = `${'x'.repeat(195)} {page}`;
    const cut = cutImportedBand(long);

    expect(Array.from(cut).length).toBeLessThanOrEqual(200);
    // The token is whole or gone — never half.
    expect(cut.includes('{page')).toBe(false);
    expect(cut.endsWith('{page}')).toBe(false);
  });
});
