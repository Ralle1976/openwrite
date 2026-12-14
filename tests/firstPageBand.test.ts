import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import {
  bandsForPage,
  DEFAULT_PAGE_SETUP,
  isFirstPageBand,
  normalizePageSetup,
} from '../src/core/pageSetup';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import { withBandValue } from '../src/core/headerFooterEditing';
import type { PageSetup } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** A document whose title page carries a head and a foot of its own. */
const SETUP: PageSetup = {
  ...DEFAULT_PAGE_SETUP,
  header: { enabled: true, left: 'Running head', right: '{size}' },
  footer: { enabled: true, left: 'Running foot', right: 'Page {page} of {total}' },
  firstPage: {
    header: { enabled: true, left: 'Title page', right: 'Confidential' },
    footer: { enabled: false, left: '', right: '' },
  },
};

describe('the bands of the first page', () => {
  it('keeps the bands of the first page in the page setup', () => {
    const setup = normalizePageSetup(SETUP);
    expect(setup.firstPage?.header?.left).toBe('Title page');
    expect(setup.firstPage?.footer?.enabled).toBe(false);
  });

  it('shows the bands of the first page on the first page only', () => {
    const setup = normalizePageSetup(SETUP);
    expect(bandsForPage(setup, 1).header.left).toBe('Title page');
    expect(bandsForPage(setup, 2).header.left).toBe('Running head');
    expect(bandsForPage(setup, 7).header.left).toBe('Running head');
  });

  it('falls back to the running band when the first page names no band of its own', () => {
    const setup = normalizePageSetup({
      ...SETUP,
      firstPage: { header: { enabled: true, left: 'Title page', right: '' } },
    });
    expect(bandsForPage(setup, 1).header.left).toBe('Title page');
    expect(bandsForPage(setup, 1).footer.left).toBe('Running foot');
  });

  it('knows which band belongs to the first page', () => {
    const setup = normalizePageSetup(SETUP);
    expect(isFirstPageBand(setup, 'header')).toBe(true);
    expect(isFirstPageBand(setup, 'footer')).toBe(true);
    expect(isFirstPageBand(normalizePageSetup({ ...SETUP, firstPage: undefined }), 'header')).toBe(false);
  });

  it('writes a changed half of the first page into the first page', () => {
    const setup = normalizePageSetup(SETUP);
    const next = withBandValue(setup, 'header', 'left', 'New title', 'first');
    expect(next.firstPage?.header?.left).toBe('New title');
    expect(next.header.left).toBe('Running head');
  });

  it('carries the first page through the Word round trip', async () => {
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup, losses } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(pageSetup?.firstPage?.header?.left).toBe('Title page');
    expect(pageSetup?.firstPage?.header?.right).toBe('Confidential');
    expect(pageSetup?.header.left).toBe('Running head');
    expect(losses).toEqual([]);
  });

  it('carries the first page through the OpenDocument round trip', async () => {
    const bytes = await exportOdtBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup, losses } = await importOdtBuffer(toArrayBuffer(bytes), 'title.odt');

    expect(pageSetup?.firstPage?.header?.left).toBe('Title page');
    expect(pageSetup?.firstPage?.header?.right).toBe('Confidential');
    expect(pageSetup?.header.left).toBe('Running head');
    expect(losses).toEqual([]);
  });

  it('writes the band of the first page into the Word file', async () => {
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = await zip.file('word/document.xml')!.async('string');

    expect(documentXml).toContain('<w:titlePg/>');
    expect(documentXml).toMatch(/<w:headerReference[^>]*w:type="first"/);
    expect(documentXml).toMatch(/<w:headerReference[^>]*w:type="default"/);
  });

  it('writes the band of the first page into the OpenDocument file', async () => {
    const bytes = await exportOdtBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');

    expect(stylesXml).toContain('<style:header-first>');
    expect(stylesXml).toContain('Title page');
    expect(stylesXml).toContain('<style:header>');
  });

  it('leaves the first page alone when the document has no title page', async () => {
    const plain: PageSetup = { ...SETUP, firstPage: undefined };
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], plain);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = await zip.file('word/document.xml')!.async('string');

    expect(documentXml).not.toContain('<w:titlePg/>');
    expect(documentXml).not.toMatch(/w:type="first"/);
  });

  it('takes the band of the first page over from a Word file', async () => {
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));

    // A Word file with a title page: `w:titlePg` and a band for the first page.
    const documentXml = (await zip.file('word/document.xml')!.async('string')).replace(
      /<w:headerReference[^>]*w:type="first"[^>]*\/>/,
      '<w:headerReference w:type="first" r:id="rIdFirst"/>',
    );
    zip.file('word/document.xml', documentXml);
    zip.file('word/headerFirst.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t xml:space="preserve">Word title page</w:t></w:r></w:p>
</w:hdr>`);
    const relsXml = (await zip.file('word/_rels/document.xml.rels')!.async('string')).replace(
      '</Relationships>',
      '<Relationship Id="rIdFirst" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="headerFirst.xml"/></Relationships>',
    );
    zip.file('word/_rels/document.xml.rels', relsXml);

    const out = await zip.generateAsync({ type: 'uint8array' });
    const { pageSetup, losses } = await importDocxBuffer(toArrayBuffer(out));

    expect(pageSetup?.firstPage?.header?.left).toBe('Word title page');
    expect(losses).toEqual([]);
  });

  it('writes the running band into the first page when the title page names none', async () => {
    // A title page with a head of its own and no foot of its own shows the
    // running foot — the file has to show the same thing.
    const setup: PageSetup = {
      ...SETUP,
      firstPage: { header: { enabled: true, left: 'Title page', right: '' } },
    };
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], setup);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const parts = Object.keys(zip.files).filter((name) => name.startsWith('word/footer'));
    const firstFooter = await zip.file(parts[parts.length - 1]!)!.async('string');

    expect(firstFooter).toContain('Running foot');
  });

  it('keeps the empty band of a title page that the file does not carry', async () => {
    // A Word file with a title page and a band for its head shows no foot on
    // the first page — Word gives the first page no foot of its own.
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = (await zip.file('word/document.xml')!.async('string')).replace(
      /<w:footerReference[^>]*w:type="first"[^>]*\/>/,
      '',
    );
    zip.file('word/document.xml', documentXml);
    const out = await zip.generateAsync({ type: 'uint8array' });
    const { pageSetup } = await importDocxBuffer(toArrayBuffer(out));

    expect(pageSetup?.firstPage?.header?.left).toBe('Title page');
    expect(pageSetup?.firstPage?.footer?.enabled).toBe(false);
  });

  it('does not name a title page that carries no band of its own', async () => {
    // A Word file whose title page shows no head at all is the common case:
    // `w:titlePg` and no band of the first page.
    const plain: PageSetup = { ...SETUP, firstPage: undefined };
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], plain);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = (await zip.file('word/document.xml')!.async('string')).replace(
      '</w:sectPr>',
      '<w:titlePg/></w:sectPr>',
    );
    zip.file('word/document.xml', documentXml);
    const out = await zip.generateAsync({ type: 'uint8array' });
    const { pageSetup, losses } = await importDocxBuffer(toArrayBuffer(out));

    expect(losses).toEqual([]);
    // Word shows nothing on the first page: its bands are switched off.
    expect(pageSetup?.firstPage?.header?.enabled).toBe(false);
    expect(pageSetup?.firstPage?.footer?.enabled).toBe(false);
  });

  it('reads a title page switch that is off by its value', async () => {
    const plain: PageSetup = { ...SETUP, firstPage: undefined };
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], plain);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const documentXml = (await zip.file('word/document.xml')!.async('string')).replace(
      '</w:sectPr>',
      '<w:titlePg w:val="false"/></w:sectPr>',
    );
    zip.file('word/document.xml', documentXml);
    const out = await zip.generateAsync({ type: 'uint8array' });
    const { pageSetup } = await importDocxBuffer(toArrayBuffer(out));

    expect(pageSetup?.firstPage).toBeUndefined();
  });

  it('shows the band of the first page on the first page of the PDF', async () => {
    const doc = {
      type: 'doc',
      content: Array.from({ length: 40 }, (_, index) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: `Line ${index}` }],
      })),
    };
    const bytes = await exportPdfBytes('Title', doc, [], SETUP);
    const text = new TextDecoder('latin1').decode(bytes);

    // The band of the first page is written on the first page, the running
    // band on the pages after it.
    expect(text).toContain('Title page');
    expect(text).toContain('Running head');
  });
});
