import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportDocxBytes } from '../src/core/docxCodec';
import { exportOdtBytes } from '../src/core/odtCodec';
import { DEFAULT_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import {
  resolveHeaderFooterSegments,
  splitHeaderFooterTemplate,
  type HeaderFooterContext,
} from '../src/core/headerFooterTemplate';
import type { PageSetup, TipTapNode } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const CONTEXT: HeaderFooterContext = {
  title: 'My Report',
  page: 1,
  total: 1,
  pageSize: 'A4',
  orientation: 'portrait',
};

const SETUP: PageSetup = {
  ...DEFAULT_PAGE_SETUP,
  header: { enabled: true, left: '{title}', right: '{size}' },
  footer: { enabled: true, left: 'OpenWrite', right: 'Page {page} of {total}' },
};

describe('Running header and footer export (AT-F13, AT-F14)', () => {
  it('keeps the page-dependent tokens apart from the literal text', () => {
    const segments = splitHeaderFooterTemplate('Page {page} of {total} — {title}', CONTEXT);

    expect(segments).toEqual([
      { kind: 'text', text: 'Page ' },
      { kind: 'page' },
      { kind: 'text', text: ' of ' },
      { kind: 'total' },
      { kind: 'text', text: ' — My Report' },
    ]);
  });

  it('resolves the title, the size and the date right away', () => {
    const segments = splitHeaderFooterTemplate('{title} | {size} | {date}', {
      ...CONTEXT,
      date: '2026-12-06',
    });

    expect(segments.every((part) => part.kind === 'text')).toBe(true);
    expect(segments.map((part) => (part.kind === 'text' ? part.text : '')).join('')).toBe(
      'My Report | A4 | 2026-12-06',
    );
  });

  it('returns nothing for a band that is switched off', () => {
    expect(
      resolveHeaderFooterSegments({ enabled: false, left: '{title}', right: '' }, CONTEXT),
    ).toBeNull();
  });

  it('writes the running head and foot into the .docx archive', async () => {
    const bytes = await exportDocxBytes('My Report', DEFAULT_DOCUMENT_CONTENT, undefined, SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));

    // The header and foot live in their own part of the archive and are
    // referenced from the section properties.
    expect(zip.file('word/header1.xml')).toBeTruthy();
    expect(zip.file('word/footer1.xml')).toBeTruthy();

    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('<w:headerReference');
    expect(documentXml).toContain('<w:footerReference');

    const headerXml = await zip.file('word/header1.xml')!.async('string');
    expect(headerXml).toContain('My Report');
    expect(headerXml).toContain('A4');

    const footerXml = await zip.file('word/footer1.xml')!.async('string');
    expect(footerXml).toContain('OpenWrite');
    // Live fields, so the exported file shows the page it is on.
    expect(footerXml).toContain('<w:instrText xml:space="preserve">PAGE</w:instrText>');
    expect(footerXml).toContain('<w:instrText xml:space="preserve">NUMPAGES</w:instrText>');
    // The old export froze the numbers into the text.
    expect(footerXml).not.toContain('Page 1 of 1');
    // The right half of a band lands on the right margin.
    expect(headerXml).toContain('<w:tab w:val="right"');
  });

  it('leaves the .docx without a head when the band is switched off', async () => {
    const setup: PageSetup = {
      ...SETUP,
      header: { enabled: false, left: '{title}', right: '{size}' },
    };
    const bytes = await exportDocxBytes('My Report', DEFAULT_DOCUMENT_CONTENT, undefined, setup);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));

    expect(zip.file('word/header1.xml')).toBeFalsy();
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).not.toContain('<w:headerReference');
    // The foot still belongs to the document.
    expect(zip.file('word/footer1.xml')).toBeTruthy();
  });

  it('writes the running head and foot into the .odt master page', async () => {
    const bytes = await exportOdtBytes('My Report', DEFAULT_DOCUMENT_CONTENT, undefined, SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const stylesXml = await zip.file('styles.xml')!.async('string');

    expect(stylesXml).toContain('<style:header>');
    expect(stylesXml).toContain('My Report');
    expect(stylesXml).toContain('A4');
    // Live fields, so the exported file shows the page it is on.
    expect(stylesXml).toContain('<text:page-number text:select-page="current"/>');
    expect(stylesXml).toContain('<text:page-count/>');
    expect(stylesXml).not.toContain('Page 1 of 1');
    // The right half of a band lands on the right margin.
    expect(stylesXml).toContain('style:type="right"');
  });

  it('keeps a document without a page setup free of header parts', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Body' }] }],
    };
    const bytes = await exportDocxBytes('Plain', doc);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));

    expect(zip.file('word/header1.xml')).toBeFalsy();
    expect(zip.file('word/footer1.xml')).toBeFalsy();
  });
});
