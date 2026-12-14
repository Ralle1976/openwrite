import { describe, expect, it } from 'vitest';
import { exportDocxBytes, importDocxBuffer } from '../src/core/docxCodec';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import type { TipTapNode } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('Title and Subtitle paragraph style round-trip', () => {
  const doc: TipTapNode = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        attrs: { styleRole: 'title' },
        content: [{ type: 'text', text: 'Annual Review' }],
      },
      {
        type: 'paragraph',
        attrs: { styleRole: 'subtitle' },
        content: [{ type: 'text', text: 'Executive Summary' }],
      },
      {
        type: 'blockquote',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Quoted insight' }] },
        ],
      },
      {
        type: 'codeBlock',
        content: [{ type: 'text', text: 'const x = 1;' }],
      },
    ],
  };

  it('serializes Title and Subtitle data-style attributes to HTML', () => {
    const html = (doc.content ?? []).map(serializeBlockHtml).join('\n');
    expect(html).toContain('<p data-style="title">Annual Review</p>');
    expect(html).toContain('<p data-style="subtitle">Executive Summary</p>');
  });

  it('round-trips Title, Subtitle, Quote, and Code through DOCX styles.xml', async () => {
    const bytes = await exportDocxBytes('Annual Review', doc, [], DEFAULT_PAGE_SETUP);
    const imported = await importDocxBuffer(toArrayBuffer(bytes));
    expect(imported.html).toContain('data-style="title"');
    expect(imported.html).toContain('Annual Review');
    expect(imported.html).toContain('data-style="subtitle"');
    expect(imported.html).toContain('Executive Summary');
    expect(imported.html).toContain('<blockquote>');
    expect(imported.html).toContain('Quoted insight');
    expect(imported.html).toContain('<pre>');
    expect(imported.html).toContain('const x = 1;');
  });

  it('round-trips Title, Subtitle, Quote, and Code through ODT office:styles', async () => {
    const bytes = await exportOdtBytes('Annual Review', doc, [], DEFAULT_PAGE_SETUP);
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'review.odt');
    expect(imported.html).toContain('data-style="title"');
    expect(imported.html).toContain('Annual Review');
    expect(imported.html).toContain('data-style="subtitle"');
    expect(imported.html).toContain('Executive Summary');
    expect(imported.html).toContain('<blockquote>');
    expect(imported.html).toContain('<pre><code>const x = 1;</code></pre>');
  });
});
