import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { SAMPLE_COMMENTS, SAMPLE_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { exportOdtBytes, importOdtBuffer } from '../src/core/odtCodec';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import type { TipTapNode } from '../src/types/document';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('ODT native export and import round-trip', () => {
  it('exports a valid ODF (.odt) ZIP container with uncompressed mimetype', async () => {
    const bytes = await exportOdtBytes('Architecture Brief', SAMPLE_DOCUMENT_CONTENT);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const mimetype = await zip.file('mimetype')?.async('string');
    expect(mimetype).toBe('application/vnd.oasis.opendocument.text');
    expect(zip.file('META-INF/manifest.xml')).toBeTruthy();
    expect(zip.file('content.xml')).toBeTruthy();
    expect(zip.file('styles.xml')).toBeTruthy();
    expect(zip.file('meta.xml')).toBeTruthy();
  });

  it('round-trips headings, inline formatting, links, blockquotes, code blocks, lists, and tables', async () => {
    const richDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'ODT Roundtrip Title' }],
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Formatting & Links' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Bold', marks: [{ type: 'bold' }] },
            { type: 'text', text: ', ' },
            { type: 'text', text: 'Italic', marks: [{ type: 'italic' }] },
            { type: 'text', text: ', ' },
            { type: 'text', text: 'Underlined', marks: [{ type: 'underline' }] },
            { type: 'text', text: ', ' },
            { type: 'text', text: 'Struck', marks: [{ type: 'strike' }] },
            { type: 'text', text: ', ' },
            { type: 'text', text: 'inlineCode()', marks: [{ type: 'code' }] },
            { type: 'text', text: ', and ' },
            {
              type: 'text',
              text: 'OASIS ODF Spec',
              marks: [{ type: 'link', attrs: { href: 'https://example.com/odf-spec' } }],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'The editor keeps ' },
            {
              type: 'text',
              text: 'deterministic local-first storage',
              marks: [{ type: 'comment', attrs: { commentId: 'note-1' } }],
            },
            { type: 'text', text: ' alive.' },
          ],
        },
        {
          type: 'blockquote',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Local-first documents should outlive any single app.' }],
            },
          ],
        },
        {
          type: 'codeBlock',
          content: [{ type: 'text', text: 'const format = "odt";\nconsole.log(format);' }],
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bullet alpha' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bullet beta' }] }] },
          ],
        },
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Step one' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Step two' }] }] },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Done task' }] }],
            },
            {
              type: 'taskItem',
              attrs: { checked: false },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Pending task' }] }],
            },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Format' }] }] },
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Status' }] }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'ODT' }] }] },
                { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Native' }] }] },
              ],
            },
          ],
        },
        { type: 'horizontalRule' },
      ],
    };

    const bytes = await exportOdtBytes('ODT Roundtrip Title', richDoc, SAMPLE_COMMENTS, {
      ...DEFAULT_PAGE_SETUP,
      pageSize: 'Letter',
      orientation: 'landscape',
      marginsMm: { top: 15, right: 18, bottom: 15, left: 18 },
    });

    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'roundtrip.odt');
    expect(imported.title).toBe('ODT Roundtrip Title');
    expect(imported.pageSetup?.pageSize).toBe('Letter');
    expect(imported.pageSetup?.orientation).toBe('landscape');
    expect(imported.pageSetup?.marginsMm).toEqual({ top: 15, right: 18, bottom: 15, left: 18 });

    expect(imported.html).toContain('<h1>ODT Roundtrip Title</h1>');
    expect(imported.html).toContain('<h2>Formatting &amp; Links</h2>');
    expect(imported.html).toContain('<strong>Bold</strong>');
    expect(imported.html).toContain('<em>Italic</em>');
    expect(imported.html).toContain('<u>Underlined</u>');
    expect(imported.html).toContain('<s>Struck</s>');
    expect(imported.html).toContain('<code>inlineCode()</code>');
    expect(imported.html).toContain('href="https://example.com/odf-spec"');
    expect(imported.html).toContain('<blockquote>');
    expect(imported.html).toContain('<pre><code>const format = &quot;odt&quot;;');
    expect(imported.html).toContain('<ul>');
    expect(imported.html).toContain('<ol>');
    expect(imported.html).toContain('data-type="taskList"');
    expect(imported.html).toContain('data-checked="true"');
    expect(imported.html).toContain('<table>');
    expect(imported.html).toContain('<th ');
    expect(imported.html).toContain('<td ');
    expect(imported.html).toContain('data-background="#f3f1ec"');
    expect(imported.html).toContain('<hr>');
    expect(imported.html).toContain('<mark class="ow-comment-mark"');
    expect(imported.comments[0]?.author).toBe('Editorial Lead');
    expect(imported.comments[0]?.quote).toBe('deterministic local-first storage');
  });

  it('embeds PNG images into Pictures/ and restores them as data URIs on import', async () => {
    const onePxPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const docWithImage: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: { src: onePxPng, alt: 'Tiny Pixel', width: 50, caption: 'Pixel caption' },
        },
      ],
    };

    const bytes = await exportOdtBytes('Image Doc', docWithImage);
    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    expect(zip.file('Pictures/image-1.png')).toBeTruthy();

    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'image-doc.odt');
    expect(imported.html).toContain('data:image/png;base64,');
    expect(imported.html).toContain('alt="Tiny Pixel"');
    expect(imported.html).toContain('Pixel caption');
  });

  it('sanitizes unsafe javascript: links when importing external ODT files', async () => {
    const zip = new JSZip();
    zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
    zip.file(
      'content.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:xlink="http://www.w3.org/1999/xlink">
  <office:body>
    <office:text>
      <text:p><text:a xlink:href="javascript:alert(1)">Bad Link</text:a></text:p>
    </office:text>
  </office:body>
</office:document-content>`,
    );

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'untrusted.odt');
    expect(imported.html).not.toContain('javascript:');
    expect(imported.html).toContain('Bad Link');
  });

  it('produces byte-identical output across repeated exports', async () => {
    const first = await exportOdtBytes('Deterministic', SAMPLE_DOCUMENT_CONTENT, SAMPLE_COMMENTS, DEFAULT_PAGE_SETUP);
    const second = await exportOdtBytes('Deterministic', SAMPLE_DOCUMENT_CONTENT, SAMPLE_COMMENTS, DEFAULT_PAGE_SETUP);

    expect(second.byteLength).toBe(first.byteLength);
    expect(Buffer.from(second).equals(Buffer.from(first))).toBe(true);

    const zip = await JSZip.loadAsync(toArrayBuffer(first));
    const metaXml = await zip.file('meta.xml')?.async('string');
    expect(metaXml).not.toContain('creation-date');
    expect(metaXml).not.toContain('<dc:date>');
    expect(metaXml).toContain('<dc:title>Deterministic</dc:title>');
  });

  it('writes an explicit timestamp into meta.xml when one is provided', async () => {
    const bytes = await exportOdtBytes(
      'Timestamped',
      SAMPLE_DOCUMENT_CONTENT,
      undefined,
      DEFAULT_PAGE_SETUP,
      { timestamp: '2026-12-04T10:00:00.000Z' },
    );

    const zip = await JSZip.loadAsync(toArrayBuffer(bytes));
    const metaXml = await zip.file('meta.xml')?.async('string');
    expect(metaXml).toContain('<meta:creation-date>2026-12-04T10:00:00.000Z</meta:creation-date>');
    expect(metaXml).toContain('<dc:date>2026-12-04T10:00:00.000Z</dc:date>');
  });

  it('imports out-of-range and surrogate character entities without throwing', async () => {
    const zip = new JSZip();
    zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
    zip.file(
      'content.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
  <office:body>
    <office:text>
      <text:p>A&#x110000;B&#xD800;C&#99999999999;D&#65;</text:p>
    </office:text>
  </office:body>
</office:document-content>`,
    );

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'entities.odt');
    expect(imported.html).toContain('ABCD');
    expect(imported.html).toContain('A');
    expect(imported.html).toContain('D');
  });

  it('clamps hostile <text:s text:c> repeat counts instead of exhausting memory', async () => {
    const zip = new JSZip();
    zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
    zip.file(
      'content.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
  <office:body>
    <office:text>
      <text:p>X<text:s text:c="1000000000"/>Y<text:s text:c="not-a-number"/>Z</text:p>
    </office:text>
  </office:body>
</office:document-content>`,
    );

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const imported = await importOdtBuffer(toArrayBuffer(bytes), 'spaces.odt');
    const spaceRun = imported.html.match(/X( +)Y/)?.[1] ?? '';
    expect(spaceRun.length).toBeGreaterThan(0);
    expect(spaceRun.length).toBeLessThanOrEqual(4096);
    expect(imported.html).toContain('Z');
  });
});
