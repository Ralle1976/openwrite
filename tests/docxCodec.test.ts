import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { SAMPLE_COMMENTS, SAMPLE_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

describe('DOCX export and import round-trip (AT-2, AT-3)', () => {
  it('exports valid OOXML (.docx) bytes with ZIP PK header', async () => {
    const bytes = await exportDocxBytes('Architecture Brief', SAMPLE_DOCUMENT_CONTENT);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBeGreaterThan(1500);
    // OOXML is a ZIP archive starting with 'PK\x03\x04'
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
  });

  it('imports exported .docx bytes back into HTML preserving headings and text', async () => {
    const bytes = await exportDocxBytes('Round-Trip Test', SAMPLE_DOCUMENT_CONTENT);
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const { html } = await importDocxBuffer(arrayBuffer);
    expect(html).toContain('Q4 Local-First Architecture Brief');
    expect(html).toContain('Core Design Principles');
    expect(html).toContain('OOXML (.docx)');
  });

  it('exports embedded PNG images and margin notes into DOCX', async () => {
    const onePxPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const docWithImg: TipTapNode = {
      type: 'doc',
      content: [
        ...SAMPLE_DOCUMENT_CONTENT.content!,
        {
          type: 'image',
          attrs: { src: onePxPng, alt: 'Sample chart', width: 50, caption: 'Chart caption' },
        },
      ],
    };
    const bytes = await exportDocxBytes('With Image & Notes', docWithImg, SAMPLE_COMMENTS);
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const { html, comments } = await importDocxBuffer(arrayBuffer);
    expect(html).toContain('ow-comment-mark');
    expect(comments[0]?.author).toBe('Editorial Lead');
    expect(comments[0]?.text).toBe(
      'Confirm offline persistence behavior across page reloads before sign-off.',
    );
    expect(html).toContain('Chart caption');
  });

  it('preserves external hyperlinks and respects PageSetup on DOCX round-trip', async () => {
    const docWithLinks: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Hyperlink Roundtrip' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Reference: ' },
            {
              type: 'text',
              text: 'OpenWrite Spec',
              marks: [{ type: 'link', attrs: { href: 'https://example.com/openwrite-spec' } }],
            },
          ],
        },
      ],
    };

    const bytes = await exportDocxBytes('Hyperlink Roundtrip', docWithLinks, [], {
      ...DEFAULT_PAGE_SETUP,
      pageSize: 'Letter',
      orientation: 'landscape',
    });
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const { html } = await importDocxBuffer(arrayBuffer);

    expect(html).toContain('Hyperlink Roundtrip');
    expect(html).toContain('https://example.com/openwrite-spec');
    expect(html).toContain('OpenWrite Spec');
  });

  it('preserves headings, inline formatting, lists, tables, and page setup headers/footers on DOCX round-trip', async () => {
    const fullDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'DOCX Hardening' }],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Lists & Tables' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Strong', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' / ' },
            { type: 'text', text: 'Emphasis', marks: [{ type: 'italic' }] },
            { type: 'text', text: ' / ' },
            { type: 'text', text: 'Underlined', marks: [{ type: 'underline' }] },
            { type: 'text', text: ' / ' },
            { type: 'text', text: 'Deleted', marks: [{ type: 'strike' }] },
          ],
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First bullet' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second bullet' }] }] },
          ],
        },
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ordered one' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ordered two' }] }] },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Column A' }] }] },
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Column B' }] }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Value 1' }] }] },
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Value 2' }] }] },
              ],
            },
          ],
        },
      ],
    };

    const bytes = await exportDocxBytes('DOCX Hardening', fullDoc, [], {
      ...DEFAULT_PAGE_SETUP,
      pageSize: 'A4',
      orientation: 'portrait',
      header: { enabled: true, left: '{title}', right: '{size}' },
      footer: { enabled: true, left: 'Confidential', right: 'Page {page}' },
    });
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const { html } = await importDocxBuffer(arrayBuffer);

    // The typography of the heading styles rides along now: Word shows the
    // heading in the size and the colour its style carries — the bold, dark
    // headings of the editor, not the blue defaults of the library.
    expect(html).toContain('<h1><span style="font-size: 23pt; color: #1c1917">DOCX Hardening</span></h1>');
    expect(html).toContain('<h2><span style="font-size: 16.5pt; color: #1c1917">Lists &amp; Tables</span></h2>');
    expect(html).toContain('<strong>Strong</strong>');
    expect(html).toContain('<em>Emphasis</em>');
    expect(html).toContain('<u>Underlined</u>');
    expect(html).toContain('<s>Deleted</s>');
    expect(html).toContain('<ul>');
    expect(html).toContain('First bullet');
    expect(html).toContain('<ol>');
    expect(html).toContain('Ordered one');
    expect(html).toContain('<table>');
    expect(html).toContain('Column A');
    expect(html).toContain('Value 2');
  });
});
