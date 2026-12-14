import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import {
  bandsForPage,
  DEFAULT_PAGE_SETUP,
  isEvenPageBand,
  normalizePageSetup,
} from '../src/core/pageSetup';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import { withBandValue } from '../src/core/headerFooterEditing';
import type { PageSetup } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** A document whose backs of the sheets carry a head of their own and no foot. */
const SETUP: PageSetup = {
  ...DEFAULT_PAGE_SETUP,
  header: { enabled: true, left: 'Running head', right: '{size}' },
  footer: { enabled: true, left: 'Running foot', right: 'Page {page} of {total}' },
  evenPage: {
    header: { enabled: true, left: 'Back of the sheet', right: '' },
    footer: { enabled: false, left: '', right: '' },
  },
};

/** The same document without bands for the backs of the sheets. */
const PLAIN: PageSetup = { ...SETUP, evenPage: undefined };

describe('the bands of the even pages', () => {
  it('keeps the bands of the even pages in the page setup', () => {
    const setup = normalizePageSetup(SETUP);
    expect(setup.evenPage?.header?.left).toBe('Back of the sheet');
    expect(setup.evenPage?.footer?.enabled).toBe(false);
  });

  it('shows the bands of the even pages on the even pages only', () => {
    const setup = normalizePageSetup(SETUP);
    expect(bandsForPage(setup, 1).header.left).toBe('Running head');
    expect(bandsForPage(setup, 2).header.left).toBe('Back of the sheet');
    expect(bandsForPage(setup, 3).header.left).toBe('Running head');
    expect(bandsForPage(setup, 8).header.left).toBe('Back of the sheet');
  });

  it('keeps a band of the even pages that is switched off off', () => {
    const setup = normalizePageSetup(SETUP);
    // Word shows nothing in a band the even pages name and switch off.
    expect(bandsForPage(setup, 2).footer.enabled).toBe(false);
    expect(bandsForPage(setup, 3).footer.enabled).toBe(true);
  });

  it('falls back to the running band when the even pages name no band of their own', () => {
    const setup = normalizePageSetup({
      ...SETUP,
      evenPage: { header: { enabled: true, left: 'Back of the sheet', right: '' } },
    });
    expect(bandsForPage(setup, 2).header.left).toBe('Back of the sheet');
    expect(bandsForPage(setup, 2).footer.left).toBe('Running foot');
  });

  it('knows which band belongs to the even pages', () => {
    const setup = normalizePageSetup(SETUP);
    expect(isEvenPageBand(setup, 'header')).toBe(true);
    expect(isEvenPageBand(setup, 'footer')).toBe(true);
    expect(isEvenPageBand(normalizePageSetup(PLAIN), 'header')).toBe(false);
  });

  it('writes a changed half of the even pages into the even pages', () => {
    const setup = normalizePageSetup(SETUP);
    const next = withBandValue(setup, 'header', 'left', 'New title', 'even');
    expect(next.evenPage?.header?.left).toBe('New title');
    expect(next.header.left).toBe('Running head');
  });

  it('carries the even pages through the Word round trip', async () => {
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup, losses } = await importDocxBuffer(toArrayBuffer(bytes));

    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    expect(pageSetup?.evenPage?.footer?.enabled).toBe(false);
    expect(pageSetup?.header.left).toBe('Running head');
    expect(losses).toEqual([]);
  });

  it('carries the even pages through the OpenDocument round trip', async () => {
    const bytes = await exportOdtBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const { pageSetup, losses } = await importOdtBuffer(toArrayBuffer(bytes), 'even.odt');

    expect(pageSetup?.evenPage?.header?.left).toBe('Back of the sheet');
    expect(pageSetup?.evenPage?.footer?.enabled).toBe(false);
    expect(pageSetup?.header.left).toBe('Running head');
    expect(losses).toEqual([]);
  });

  it('switches the even pages on in the settings of the Word file', async () => {
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const settingsXml = await zip.file('word/settings.xml')!.async('string');
    const documentXml = await zip.file('word/document.xml')!.async('string');

    // Word ignores every band of the even pages without the switch.
    expect(settingsXml).toMatch(/<w:evenAndOddHeaders\s*\/>/);
    expect(documentXml).toMatch(/<w:headerReference[^>]*w:type="even"/);
    expect(documentXml).toMatch(/<w:footerReference[^>]*w:type="even"/);
  });

  it('leaves the switch of the even pages off when the document has no bands for them', async () => {
    const bytes = await exportDocxBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], PLAIN);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const settingsXml = await zip.file('word/settings.xml')!.async('string');
    const documentXml = await zip.file('word/document.xml')!.async('string');

    // The library writes the switch into every file; here it is off by value.
    expect(settingsXml).toContain('<w:evenAndOddHeaders w:val="false"/>');
    expect(documentXml).not.toMatch(/w:type="even"/);
    const { pageSetup, losses } = await importDocxBuffer(toArrayBuffer(bytes));
    expect(pageSetup?.evenPage).toBeUndefined();
    expect(losses).toEqual([]);
  });

  it('writes the band of the even pages into the OpenDocument file', async () => {
    const bytes = await exportOdtBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');

    expect(stylesXml).toContain('<style:header-left>');
    expect(stylesXml).toContain('Back of the sheet');
    // The hidden band keeps the foot of the document off the backs of the
    // sheets; LibreOffice drops every foot of the page when the hidden band
    // closes itself, so the element carries an empty paragraph instead.
    expect(stylesXml).toContain(
      '<style:footer-left style:display="false"><text:p text:style-name="Footer"/></style:footer-left>',
    );
    expect(stylesXml).not.toContain('style:page-usage');
  });

  it('leaves the even pages alone when the document has no bands for them', async () => {
    const bytes = await exportOdtBytes('Title', DEFAULT_DOCUMENT_CONTENT, [], PLAIN);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');

    expect(stylesXml).not.toContain('<style:header-left>');
    expect(stylesXml).not.toContain('<style:footer-left>');
  });

  it('shows the bands of the even pages in the PDF', async () => {
    const doc = {
      type: 'doc',
      content: Array.from({ length: 40 }, (_, index) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: `Line ${index}` }],
      })),
    };
    const bytes = await exportPdfBytes('Title', doc, [], SETUP);
    const text = new TextDecoder('latin1').decode(bytes);

    expect(text).toContain('Back of the sheet');
    expect(text).toContain('Running head');
  });
});
