import JSZip from 'jszip';
import { describe, expect, it, vi } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { importHtmlDocument, jsonToStandaloneHtml } from '../src/core/htmlCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { importMarkdownDocument, jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { exportPdfBytes } from '../src/core/pdf/exportPdf';
import {
  buildSignatureBlockHtml,
  decodeSignatureMarker,
  encodeSignatureMarker,
  normalizeSignatureData,
} from '../src/core/signatureRoundTrip';
import type { TipTapNode } from '../src/types/document';

const SAMPLE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function signatureDoc(attrs: Record<string, unknown>, extraBlocks: TipTapNode[] = []): TipTapNode {
  return {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Approval Memo' }] },
      ...extraBlocks,
      { type: 'signatureBlock', attrs },
    ],
  };
}

const SIGNED_ATTRS = {
  src: SAMPLE_PNG,
  signerName: 'Dr. Erika Muster',
  signerRole: 'Chief Legal Officer',
  signedDate: '2026-12-19',
  signedPlace: 'München',
  status: 'approved',
  captureMode: 'draw',
  width: 60,
};

describe('Signature & Approval Block Round-Trip (AT-F43)', () => {
  it('encodes and decodes UTF-8 signature markers and normalizes unsafe inputs', () => {
    const normalized = normalizeSignatureData({
      ...SIGNED_ATTRS,
      width: 400,
    });
    expect(normalized.width).toBe(100);
    expect(normalized.src).toBe(SAMPLE_PNG);

    const marker = encodeSignatureMarker(normalized);
    expect(marker.startsWith('ow-sig:v1:')).toBe(true);
    const decoded = decodeSignatureMarker(marker);
    expect(decoded).toMatchObject({
      signerName: 'Dr. Erika Muster',
      signerRole: 'Chief Legal Officer',
      signedDate: '2026-12-19',
      signedPlace: 'München',
      status: 'approved',
      captureMode: 'draw',
      width: 100,
    });

    const unsafe = normalizeSignatureData({
      src: 'javascript:alert(1)',
      signerName: 'Unsafe',
      status: 'unknown',
      captureMode: 'other',
      width: -5,
    });
    expect(unsafe.src).toBe('');
    expect(unsafe.status).toBe('signed');
    expect(unsafe.captureMode).toBe('draw');
    expect(unsafe.width).toBe(50);
  });

  it('exports signature block to PDF with vector card, badge, ink strokes, and metadata without splitting across pages', async () => {
    const filler: TipTapNode[] = Array.from({ length: 42 }, (_, idx) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: `Clause ${idx + 1}: Standard contractual terms apply cleanly across pages.` }],
    }));
    const bytes = await exportPdfBytes('Approval Memo', signatureDoc(SIGNED_ATTRS, filler), [], DEFAULT_PAGE_SETUP);
    const pdf = new TextDecoder('latin1').decode(bytes);

    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('(APPROVED) Tj');
    expect(pdf).toContain('(Dr. Erika Muster');
    expect(pdf).toContain('Chief Legal Officer) Tj');
    expect(pdf).toContain('2026-12-19) Tj');
    expect(pdf).toContain('re f');
    expect(pdf).toContain('re S');
    expect(pdf).toContain(' l S');
    expect((pdf.match(/\/Type \/Page[^s]/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('embeds raster signature XObject in PDF when canvas JPEG conversion is available', async () => {
    const fakeJpegBytes = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x20, 0x03, 0x01, 0x22, 0x00,
    ]);
    const fakeJpegUrl = `data:image/jpeg;base64,${Buffer.from(fakeJpegBytes).toString('base64')}`;
    const origDoc = globalThis.document;
    const origImage = globalThis.Image;

    class MockImage {
      naturalWidth = 32;
      naturalHeight = 16;
      src = '';
      async decode() {}
    }
    vi.stubGlobal('Image', MockImage);
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ fillStyle: '', fillRect: () => {}, drawImage: () => {} }),
        toDataURL: () => fakeJpegUrl,
      }),
    });

    try {
      const bytes = await exportPdfBytes('Raster Signature PDF', signatureDoc(SIGNED_ATTRS), [], DEFAULT_PAGE_SETUP);
      const pdf = new TextDecoder('latin1').decode(bytes);
      expect(pdf).toContain('/Type /XObject /Subtype /Image');
      expect(pdf).toContain('/Filter /DCTDecode');
      expect(pdf).toContain('/Im0 Do');
    } finally {
      vi.stubGlobal('document', origDoc);
      vi.stubGlobal('Image', origImage);
    }
  });

  it('round-trips signature block through DOCX media, XML, and importDocxBuffer without breaking regular tables', async () => {
    const doc = signatureDoc(SIGNED_ATTRS, [
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Item' }] }] },
              { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Owner' }] }] },
            ],
          },
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Sign-off' }] }] },
              { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Legal' }] }] },
            ],
          },
        ],
      },
    ]);

    const bytes = await exportDocxBytes('Approval Memo', doc, [], DEFAULT_PAGE_SETUP);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const mediaFiles = Object.keys(zip.files).filter((name) => name.startsWith('word/media/'));
    expect(mediaFiles.length).toBeGreaterThanOrEqual(1);
    const docXml = await zip.file('word/document.xml')?.async('string');
    expect(docXml).toContain('Dr. Erika Muster');
    expect(docXml).toContain('Chief Legal Officer');

    const imported = await importDocxBuffer(toArrayBuffer(bytes));
    expect(imported.html).toContain('data-ow-signature="true"');
    expect(imported.html).toContain('data-signer-name="Dr. Erika Muster"');
    expect(imported.html).toContain('data-signer-role="Chief Legal Officer"');
    expect(imported.html).toContain('data-signed-date="2026-12-19"');
    expect(imported.html).toContain('data-signed-place="München"');
    expect(imported.html).toContain('data-status="approved"');
    expect(imported.html).toContain('data-capture-mode="draw"');
    expect(imported.html).toContain('data-width="60"');
    expect(imported.html).toContain('src="data:image/png;base64,');
    // Regular table remains a table.
    expect(imported.html).toContain('<table>');
    expect(imported.html).toContain('Sign-off');
  });

  it('round-trips pending signature block without PNG through DOCX', async () => {
    const pendingDoc = signatureDoc({
      src: '',
      signerName: 'Alex Vance',
      signerRole: 'Finance Lead',
      signedDate: '2026-12-20',
      signedPlace: 'Berlin',
      status: 'pending',
      captureMode: 'typed',
      width: 50,
    });
    const bytes = await exportDocxBytes('Pending Memo', pendingDoc, [], DEFAULT_PAGE_SETUP);
    const imported = await importDocxBuffer(toArrayBuffer(bytes));

    expect(imported.html).toContain('data-ow-signature="true"');
    expect(imported.html).toContain('data-signer-name="Alex Vance"');
    expect(imported.html).toContain('data-signer-role="Finance Lead"');
    expect(imported.html).toContain('data-signed-date="2026-12-20"');
    expect(imported.html).toContain('data-signed-place="Berlin"');
    expect(imported.html).toContain('data-status="pending"');
  });

  it('round-trips signature block through ODT Pictures media, manifest, content.xml, and importOdtBuffer', async () => {
    const doc = signatureDoc(SIGNED_ATTRS);
    const first = await exportOdtBytes('Approval Memo', doc, [], DEFAULT_PAGE_SETUP);
    const second = await exportOdtBytes('Approval Memo', doc, [], DEFAULT_PAGE_SETUP);
    expect(Buffer.from(first)).toEqual(Buffer.from(second));

    const zip = await JSZip.loadAsync(toArrayBuffer(first));
    expect(zip.file('Pictures/signature-1.png')).toBeTruthy();
    const manifest = await zip.file('META-INF/manifest.xml')?.async('string');
    expect(manifest).toContain('Pictures/signature-1.png');
    const contentXml = await zip.file('content.xml')?.async('string');
    expect(contentXml).toContain('<draw:frame');
    expect(contentXml).toContain('Dr. Erika Muster');

    const imported = await importOdtBuffer(toArrayBuffer(first));
    expect(imported.html).toContain('data-ow-signature="true"');
    expect(imported.html).toContain('data-signer-name="Dr. Erika Muster"');
    expect(imported.html).toContain('data-signer-role="Chief Legal Officer"');
    expect(imported.html).toContain('data-signed-date="2026-12-19"');
    expect(imported.html).toContain('data-signed-place="München"');
    expect(imported.html).toContain('data-status="approved"');
    expect(imported.html).toContain('data-capture-mode="draw"');
    expect(imported.html).toContain('data-width="60"');
    expect(imported.html).toContain(SAMPLE_PNG);
  });

  it('round-trips signature block through standalone HTML and Markdown without sanitization loss', () => {
    const doc = signatureDoc(SIGNED_ATTRS);
    const blockHtml = serializeBlockHtml(doc.content![1]);
    expect(blockHtml).toContain('data-ow-signature="true"');
    expect(blockHtml).toContain(SAMPLE_PNG);

    const standalone = jsonToStandaloneHtml('Approval Memo', doc, { pageSetup: DEFAULT_PAGE_SETUP });
    expect(standalone).toContain('.ow-signature-card');
    expect(standalone).toContain('data-ow-signature="true"');
    const reimportedHtml = importHtmlDocument(standalone);
    expect(reimportedHtml.html).toContain('data-ow-signature="true"');
    expect(reimportedHtml.html).toContain('data-signer-name="Dr. Erika Muster"');
    expect(reimportedHtml.html).toContain('data-status="approved"');
    expect(reimportedHtml.html).toContain(SAMPLE_PNG);

    const md = jsonToMarkdown(doc);
    expect(md).toContain('# Approval Memo');
    expect(md).toContain('data-ow-signature="true"');
    const fromMdHtml = markdownToHtml(md);
    expect(fromMdHtml).toContain('data-ow-signature="true"');
    expect(fromMdHtml).toContain('data-signer-name="Dr. Erika Muster"');
    expect(fromMdHtml).toContain(SAMPLE_PNG);

    const importedMd = importMarkdownDocument(md);
    expect(importedMd.title).toBe('Approval Memo');
    expect(importedMd.html).toContain('data-ow-signature="true"');
    expect(buildSignatureBlockHtml({ status: 'pending', signerName: 'Test' })).toContain('data-status="pending"');
  });
});
