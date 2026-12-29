import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { clampImageWidthPercent } from '../src/core/imageAttrs';
import { readImportedFile } from '../src/core/documentImport';
import { normalizeLibraryEntries } from '../src/core/documentLibrary';
import {
  decodeHtmlEntities,
  hasUnsafeScheme,
  sanitizeImportedHtml,
} from '../src/core/htmlSanitizer';
import { jsonToStandaloneHtml, sanitizeHtmlUrl } from '../src/core/htmlCodec';
import { serializeBlockHtml } from '../src/core/htmlSerializer';
import { importLibraryBundle, LIBRARY_BUNDLE_KIND, LIBRARY_BUNDLE_VERSION } from '../src/core/libraryBundle';
import { importMarkdownDocument, jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import type { TipTapNode } from '../src/types/document';

describe('Image width clamping (no NaN geometry)', () => {
  it('falls back to the default for non-numeric or missing widths', () => {
    expect(clampImageWidthPercent('wide')).toBe(75);
    expect(clampImageWidthPercent(undefined)).toBe(75);
    expect(clampImageWidthPercent(null)).toBe(75);
    expect(clampImageWidthPercent('abc')).toBe(75);
    expect(clampImageWidthPercent(Number.NaN)).toBe(75);
    expect(clampImageWidthPercent(Number.POSITIVE_INFINITY)).toBe(75);
    expect(clampImageWidthPercent({ toString: 1, valueOf: 1 })).toBe(75);
    expect(clampImageWidthPercent(Object.create(null))).toBe(75);
  });

  it('clamps numeric widths into the supported range', () => {
    expect(clampImageWidthPercent(50)).toBe(50);
    expect(clampImageWidthPercent('50')).toBe(50);
    expect(clampImageWidthPercent('50%')).toBe(50);
    expect(clampImageWidthPercent(5)).toBe(15);
    expect(clampImageWidthPercent(500)).toBe(100);
    expect(clampImageWidthPercent(0)).toBe(15);
  });
});

describe('URL scheme hardening', () => {
  it('blocks entity-encoded, unquoted, and control-character javascript: URLs', () => {
    expect(hasUnsafeScheme('javascript:alert(1)')).toBe(true);
    expect(hasUnsafeScheme('&#106;avascript:alert(1)')).toBe(true);
    expect(hasUnsafeScheme('&#x6A;avascript:alert(1)')).toBe(true);
    expect(hasUnsafeScheme('java&#115;cript:alert(1)')).toBe(true);
    expect(hasUnsafeScheme('java\tscript:alert(1)')).toBe(true);
    expect(hasUnsafeScheme('JaVaScRiPt:alert(1)')).toBe(true);
    expect(hasUnsafeScheme('vbscript:msgbox(1)')).toBe(true);
    expect(hasUnsafeScheme('data:text/html;base64,PHNjcmlwdD4=')).toBe(true);
  });

  it('keeps safe absolute and relative URLs', () => {
    expect(hasUnsafeScheme('https://example.com/a')).toBe(false);
    expect(hasUnsafeScheme('http://example.com')).toBe(false);
    expect(hasUnsafeScheme('mailto:hi@example.com')).toBe(false);
    expect(hasUnsafeScheme('tel:+123456')).toBe(false);
    expect(hasUnsafeScheme('#anchor')).toBe(false);
    expect(hasUnsafeScheme('/relative/path')).toBe(false);
    expect(hasUnsafeScheme('docs/page.html')).toBe(false);
    expect(hasUnsafeScheme('data:image/png;base64,iVBORw0KGgo=', true)).toBe(false);
    expect(hasUnsafeScheme('data:image/png;base64,iVBORw0KGgo=', false)).toBe(true);
  });

  it('decodes entities with code-point bounds instead of throwing', () => {
    expect(decodeHtmlEntities('&#106;')).toBe('j');
    expect(decodeHtmlEntities('&amp;')).toBe('&');
    expect(decodeHtmlEntities('&#x110000;')).toBe('&#x110000;');
    expect(decodeHtmlEntities('&#xD800;')).toBe('&#xD800;');
  });

  it('sanitizeHtmlUrl rejects encoded schemes and keeps safe ones', () => {
    expect(sanitizeHtmlUrl('&#106;avascript:alert(1)')).toBe('');
    expect(sanitizeHtmlUrl('java\nscript:alert(1)')).toBe('');
    expect(sanitizeHtmlUrl('https://example.com/docs')).toBe('https://example.com/docs');
    expect(sanitizeHtmlUrl('data:image/png;base64,iVBORw0KGgo=', true)).toContain('data:image/png');
  });
});

describe('Imported HTML sanitization', () => {
  it('strips unquoted and entity-encoded javascript: hrefs', () => {
    const dirty = `<p><a href=javascript:alert(1)>Unquoted</a></p>
      <p><a href="&#106;avascript:alert(1)">Encoded</a></p>
      <p><a href="java&#9;script:alert(1)">Tabbed</a></p>`;
    const clean = sanitizeImportedHtml(dirty);
    expect(clean).not.toMatch(/javascript:/i);
    expect(clean).not.toContain('alert(1)');
    expect(clean).toContain('Unquoted');
    expect(clean).toContain('Encoded');
    expect(clean).toContain('Tabbed');
  });

  it('drops formaction and <base href> while keeping safe markup', () => {
    const dirty = `<base href="https://evil.example/">
      <form action="https://example.com/ok"><button formaction="javascript:alert(1)">Go</button></form>
      <p>Kept</p>`;
    const clean = sanitizeImportedHtml(dirty);
    expect(clean).not.toContain('<base');
    expect(clean).not.toContain('evil.example');
    expect(clean).not.toContain('formaction');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('Kept');
  });

  it('removes event handlers in every quoting style', () => {
    const dirty = `<div onclick="evil()" onmouseover='evil()' onfocus=evil()>Text</div>`;
    const clean = sanitizeImportedHtml(dirty);
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('onmouseover');
    expect(clean).not.toContain('onfocus');
    expect(clean).toContain('Text');
  });

  it('does not double-encode already-escaped attribute values', () => {
    const clean = sanitizeImportedHtml('<a href="https://example.com/?a=1&amp;b=2">Link</a>');
    expect(clean).toContain('href="https://example.com/?a=1&amp;b=2"');
    expect(clean).not.toContain('&amp;amp;');
  });

  it('keeps data-image sources and data attributes used by TipTap', () => {
    const dirty = `<ul data-type="taskList"><li data-type="taskItem" data-checked="true"><input type="checkbox" checked="" disabled=""> Done</li></ul>
      <img src="data:image/png;base64,iVBORw0KGgo=" alt="Pixel">`;
    const clean = sanitizeImportedHtml(dirty);
    expect(clean).toContain('data-type="taskList"');
    expect(clean).toContain('data-checked="true"');
    expect(clean).toContain('type="checkbox"');
    expect(clean).toContain('data:image/png;base64,iVBORw0KGgo=');
  });
});

describe('Markdown XSS hardening', () => {
  it('sanitizes raw HTML embedded in Markdown', () => {
    const hostile = `# Title

<script>window.pwn = true;</script>

<img src=x onerror=alert(1)>

[Bad](javascript:alert(1))

Safe paragraph.
`;
    const html = markdownToHtml(hostile);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('Safe paragraph.');
  });

  it('imports hostile Markdown without executable markup', () => {
    const imported = importMarkdownDocument(
      '<iframe src="https://evil.example"></iframe>\n\n[Link](&#106;avascript:alert(1))\n',
      'hostile.md',
    );
    expect(imported.html).not.toContain('<iframe');
    expect(imported.html).not.toMatch(/javascript:/i);
  });

  it('drops unsafe link and image targets on Markdown export', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Bad link',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
            { type: 'text', text: ' and ' },
            {
              type: 'text',
              text: 'Good link',
              marks: [{ type: 'link', attrs: { href: 'https://example.com/spec' } }],
            },
          ],
        },
        {
          type: 'image',
          attrs: { src: 'javascript:alert(1)', alt: 'Evil' },
        },
      ],
    };

    const md = jsonToMarkdown(doc);
    expect(md).not.toContain('javascript:');
    expect(md).toContain('Bad link');
    expect(md).toContain('[Good link](https://example.com/spec)');
    expect(md).not.toContain('![Evil]');
  });

  it('escapes Markdown link labels so they cannot break out', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'a]b[c',
              marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
            },
          ],
        },
      ],
    };

    expect(jsonToMarkdown(doc)).toContain('[a\\]b\\[c](https://example.com)');
  });
});

const SAFE_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SAFE_AVIF = 'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUI=';

function collectLinkHrefs(node: TipTapNode, out: string[] = []): string[] {
  for (const mark of node.marks ?? []) {
    if (mark.type === 'link' && typeof mark.attrs?.href === 'string') {
      out.push(mark.attrs.href);
    }
  }
  for (const child of node.content ?? []) collectLinkHrefs(child, out);
  return out;
}

function collectImageSrcs(node: TipTapNode, out: string[] = []): string[] {
  if (node.type === 'image' && typeof node.attrs?.src === 'string') {
    out.push(node.attrs.src);
  }
  for (const child of node.content ?? []) collectImageSrcs(child, out);
  return out;
}

function collectAllText(node: TipTapNode, out: string[] = []): string[] {
  if (typeof node.text === 'string') out.push(node.text);
  for (const child of node.content ?? []) collectAllText(child, out);
  return out;
}

function buildDeepNestedDoc(depth: number): TipTapNode {
  let inner: TipTapNode = {
    type: 'paragraph',
    content: [{ type: 'text', text: 'DEEP-CONTENT-MUST-NOT-BE-TRUNCATED' }],
  };
  for (let i = 0; i < depth; i += 1) {
    inner = { type: 'blockquote', content: [inner] };
  }
  return { type: 'doc', content: [inner] };
}

describe('Sidecar JSON and library URL scheme hardening (#69)', () => {
  const hostileSidecarDoc: TipTapNode = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'JS ', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] },
          { type: 'text', text: 'VBS ', marks: [{ type: 'link', attrs: { href: 'vbscript:msgbox(1)' } }] },
          { type: 'text', text: 'Ent ', marks: [{ type: 'link', attrs: { href: '&#106;avascript:alert(1)' } }] },
          { type: 'text', text: 'Data ', marks: [{ type: 'link', attrs: { href: 'data:text/html;base64,PHNjcmlwdD4=' } }] },
          { type: 'text', text: 'Safe ', marks: [{ type: 'link', attrs: { href: 'https://example.com/ok' } }] },
          { type: 'text', text: 'Tel', marks: [{ type: 'link', attrs: { href: 'tel:+4912345' } }] },
        ],
      },
      {
        type: 'image',
        attrs: { src: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+', alt: 'Evil SVG' },
      },
      {
        type: 'image',
        attrs: { src: 'javascript:alert(1)', alt: 'Evil JS' },
      },
      {
        type: 'image',
        attrs: { src: 'vbscript:msgbox(1)', alt: 'Evil VBS' },
      },
      {
        type: 'image',
        attrs: { src: SAFE_PNG, alt: 'Good PNG' },
      },
    ],
  };

  it('strips unsafe link and image URL schemes when importing sidecar JSON (.openwrite.json / .json / .owrite)', async () => {
    for (const filename of ['hostile.openwrite.json', 'hostile.json', 'hostile.owrite']) {
      const file = new File(
        [JSON.stringify({ version: '0.4', title: 'Hostile', doc: hostileSidecarDoc, comments: [] })],
        filename,
        { type: 'application/json' },
      );

      const outcome = await readImportedFile(file, () => true);
      expect(outcome.ok, filename).toBe(true);
      if (!outcome.ok || outcome.file.content.kind !== 'json') continue;

      const hrefs = collectLinkHrefs(outcome.file.content.doc);
      expect(hrefs).toEqual(['https://example.com/ok', 'tel:+4912345']);

      const srcs = collectImageSrcs(outcome.file.content.doc);
      expect(srcs).toEqual([SAFE_PNG]);
    }
  });

  it('keeps a valid paragraph when every top-level image in a sidecar is stripped', async () => {
    const onlyEvilImage: TipTapNode = {
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'data:image/svg+xml,<svg onload=alert(1)>' } }],
    };
    const file = new File(
      [JSON.stringify({ version: '0.4', title: 'Only Evil', doc: onlyEvilImage, comments: [] })],
      'only-evil.openwrite.json',
      { type: 'application/json' },
    );

    const outcome = await readImportedFile(file, () => true);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.file.content.kind !== 'json') return;

    expect(collectImageSrcs(outcome.file.content.doc)).toEqual([]);
    expect(outcome.file.content.doc.content?.length).toBeGreaterThan(0);
    expect(outcome.file.content.doc.content?.[0]?.type).toBe('paragraph');
  });

  it('strips unsafe link and image URL schemes when normalizing library entries and bundles', () => {
    const normalized = normalizeLibraryEntries([
      {
        id: 'lib-sec-1',
        title: 'Stored Hostile',
        doc: hostileSidecarDoc,
        comments: [],
        sources: [],
        wordCount: 5,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    expect(normalized).toHaveLength(1);
    expect(collectLinkHrefs(normalized[0].doc)).toEqual(['https://example.com/ok', 'tel:+4912345']);
    expect(collectImageSrcs(normalized[0].doc)).toEqual([SAFE_PNG]);

    const bundleResult = importLibraryBundle(
      JSON.stringify({
        kind: LIBRARY_BUNDLE_KIND,
        version: LIBRARY_BUNDLE_VERSION,
        exportedAt: '2026-01-01T00:00:00.000Z',
        entries: [
          {
            id: 'lib-sec-2',
            title: 'Bundle Hostile',
            doc: hostileSidecarDoc,
            comments: [],
            sources: [],
            wordCount: 5,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      }),
    );
    expect(bundleResult.ok).toBe(true);
    if (!bundleResult.ok) return;
    expect(collectLinkHrefs(bundleResult.entries[0].doc)).toEqual(['https://example.com/ok', 'tel:+4912345']);
    expect(collectImageSrcs(bundleResult.entries[0].doc)).toEqual([SAFE_PNG]);
  });

  it('preserves AVIF raster data images while replacing SVG/HEIC/TIFF/ICO with visible placeholders that keep captions (#69 R2)', async () => {
    const docWithFormats: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: SAFE_AVIF, alt: 'AVIF photo', caption: 'Kept AVIF' } },
        {
          type: 'image',
          attrs: {
            src: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+',
            alt: 'Vector diagram',
            caption: 'Figure 2: Legacy SVG',
          },
        },
        {
          type: 'image',
          attrs: {
            src: 'data:image/heic;base64,AAAA',
            alt: 'Phone shot',
            caption: 'Figure 3: HEIC photo',
          },
        },
        {
          type: 'image',
          attrs: {
            src: 'data:image/tiff;base64,SUkqAA==',
            caption: 'Figure 4: TIFF scan',
          },
        },
        {
          type: 'image',
          attrs: {
            src: 'data:image/x-icon;base64,AAABAAE=',
            alt: 'Favicon',
          },
        },
      ],
    };

    expect(sanitizeHtmlUrl(SAFE_AVIF, true)).toBe(SAFE_AVIF);

    const file = new File(
      [JSON.stringify({ version: '0.4', title: 'Image Formats', doc: docWithFormats, comments: [] })],
      'formats.openwrite.json',
      { type: 'application/json' },
    );

    const outcome = await readImportedFile(file, () => true);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.file.content.kind !== 'json') return;

    // AVIF survives intact as an image node; unsafe/unsupported formats do not.
    expect(collectImageSrcs(outcome.file.content.doc)).toEqual([SAFE_AVIF]);

    // Removed images leave visible placeholder paragraphs that preserve captions and alt labels.
    const text = collectAllText(outcome.file.content.doc).join('\n');
    expect(text).toContain('Figure 2: Legacy SVG');
    expect(text).toContain('Figure 3: HEIC photo');
    expect(text).toContain('Figure 4: TIFF scan');
    expect(text).toContain('Favicon');
    expect(text).not.toContain('data:image/svg+xml');
  });

  it('visibly rejects sidecars nested deeper than 64 levels instead of silently truncating text (#69 R2)', async () => {
    const deepDoc = buildDeepNestedDoc(66);
    const file = new File(
      [JSON.stringify({ version: '0.4', title: 'Too Deep', doc: deepDoc, comments: [] })],
      'deep.openwrite.json',
      { type: 'application/json' },
    );

    const outcome = await readImportedFile(file, () => true);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error).toBe('Document too deeply nested');

    // Library normalization drops too-deep entries instead of truncating or crashing sibling entries.
    const entries = normalizeLibraryEntries([
      {
        id: 'lib-deep-1',
        title: 'Too Deep',
        doc: deepDoc,
        comments: [],
        sources: [],
        wordCount: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'lib-ok-1',
        title: 'Valid Sibling',
        doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'OK' }] }] },
        comments: [],
        sources: [],
        wordCount: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ]);
    expect(entries.map((entry) => entry.id)).toEqual(['lib-ok-1']);
  });

  it('rejects non-string href/src objects with broken toString/valueOf without throwing TypeError (#69 R2)', async () => {
    const hostileObj = { toString: 1, valueOf: 1 };
    const docWithObjectAttrs = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Kept text',
              marks: [{ type: 'link', attrs: { href: hostileObj } }],
            },
          ],
        },
        {
          type: 'image',
          attrs: { src: hostileObj, alt: hostileObj, caption: 'Kept caption' },
        },
      ],
    } as unknown as TipTapNode;

    const file = new File(
      [JSON.stringify({ version: '0.4', title: 'Obj Attrs', doc: docWithObjectAttrs, comments: [] })],
      'obj-attrs.openwrite.json',
      { type: 'application/json' },
    );

    const outcome = await readImportedFile(file, () => true);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.file.content.kind !== 'json') return;

    expect(collectLinkHrefs(outcome.file.content.doc)).toEqual([]);
    expect(collectImageSrcs(outcome.file.content.doc)).toEqual([]);
    const text = collectAllText(outcome.file.content.doc).join('\n');
    expect(text).toContain('Kept text');
    expect(text).toContain('Kept caption');
  });

  it('strips non-string/non-number width and link target/rel objects on otherwise safe nodes (#69 R3)', async () => {
    const hostileObj = { toString: 1, valueOf: 1 };
    const docWithSafeUrlsAndHostileAttrs = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Safe Link',
              marks: [
                {
                  type: 'link',
                  attrs: {
                    href: 'https://example.com/ok',
                    target: hostileObj,
                    rel: hostileObj,
                    class: '_ok',
                  },
                },
              ],
            },
          ],
        },
        {
          type: 'image',
          attrs: {
            src: SAFE_PNG,
            width: hostileObj,
            alt: hostileObj,
            caption: 'Kept Safe Caption',
          },
        },
      ],
    } as unknown as TipTapNode;

    const file = new File(
      [JSON.stringify({ version: '0.4', title: 'Hostile Extra Attrs', doc: docWithSafeUrlsAndHostileAttrs, comments: [] })],
      'extra-attrs.openwrite.json',
      { type: 'application/json' },
    );

    const outcome = await readImportedFile(file, () => true);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.file.content.kind !== 'json') return;

    const linkMark = outcome.file.content.doc.content?.[0]?.content?.[0]?.marks?.[0];
    expect(linkMark?.attrs?.href).toBe('https://example.com/ok');
    expect(linkMark?.attrs?.target).toBeUndefined();
    expect(linkMark?.attrs?.rel).toBeUndefined();
    expect(linkMark?.attrs?.class).toBe('_ok');

    const imgNode = outcome.file.content.doc.content?.[1];
    expect(imgNode?.attrs?.src).toBe(SAFE_PNG);
    expect(imgNode?.attrs?.width).toBeUndefined();
    expect(imgNode?.attrs?.alt).toBeUndefined();
    expect(imgNode?.attrs?.caption).toBe('Kept Safe Caption');
  });

  it('localizes removed-image placeholder text via existing DE/EN i18n (#69 R3)', async () => {
    const { sanitizeSidecarDoc } = await import('../src/core/importGuards');
    const { deCore } = await import('../src/i18n/de.core');
    const { enCore } = await import('../src/i18n/en.core');
    const svgDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: {
            src: 'data:image/svg+xml;base64,PHN2Zy8+',
            alt: 'Logo',
            caption: 'Abb. 1',
          },
        },
      ],
    };

    const deText = collectAllText(sanitizeSidecarDoc(svgDoc, 'de')).join('\n');
    expect(deText).toContain(deCore['image.blockedPlaceholder']);
    expect(deText).toContain('Logo');
    expect(deText).toContain('Abb. 1');

    const enText = collectAllText(sanitizeSidecarDoc(svgDoc, 'en')).join('\n');
    expect(enText).toContain(enCore['image.blockedPlaceholder']);
    expect(enText).toContain('Logo');
    expect(enText).toContain('Abb. 1');
  });

  it('exports blocked/empty-src image placeholders as visible text preserving alt and caption in HTML and Markdown (#69 R4)', () => {
    const docWithBlockedImages: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: { src: '', alt: 'Vector chart', caption: 'Figure 1: Architecture' },
        },
        {
          type: 'image',
          attrs: {
            src: 'data:image/svg+xml;base64,PHN2Zy8+',
            alt: 'Legacy icon',
            caption: 'Figure 2: Legacy SVG',
          },
        },
        {
          type: 'image',
          attrs: { src: '', caption: 'Caption only figure' },
        },
      ],
    };

    const blockHtml = serializeBlockHtml(docWithBlockedImages.content![0]!);
    expect(blockHtml).toContain('<p>');
    expect(blockHtml).not.toContain('<img');
    expect(blockHtml).toContain('Vector chart');
    expect(blockHtml).toContain('Figure 1: Architecture');

    const standaloneHtml = jsonToStandaloneHtml('Blocked Export', docWithBlockedImages);
    expect(standaloneHtml).not.toContain('<img');
    expect(standaloneHtml).not.toContain('data:image/svg+xml');
    expect(standaloneHtml).toContain('Vector chart');
    expect(standaloneHtml).toContain('Figure 1: Architecture');
    expect(standaloneHtml).toContain('Legacy icon');
    expect(standaloneHtml).toContain('Figure 2: Legacy SVG');
    expect(standaloneHtml).toContain('Caption only figure');

    const md = jsonToMarkdown(docWithBlockedImages);
    expect(md).not.toContain('![');
    expect(md).not.toContain('data:image/svg+xml');
    expect(md).toContain('Vector chart');
    expect(md).toContain('Figure 1: Architecture');
    expect(md).toContain('Legacy icon');
    expect(md).toContain('Figure 2: Legacy SVG');
    expect(md).toContain('Caption only figure');
  });

  it('strips hostile non-primitive object attrs on textStyle marks and paragraph/heading nodes (#69 R4)', async () => {
    const hostileObj = { toString: 1, valueOf: 1 };
    const hostileStyleDoc = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: hostileObj, textAlign: hostileObj, lineHeight: hostileObj },
          content: [{ type: 'text', text: 'Safe heading' }],
        },
        {
          type: 'paragraph',
          attrs: { textAlign: hostileObj, lineHeight: hostileObj },
          content: [
            {
              type: 'text',
              text: 'Styled text',
              marks: [
                {
                  type: 'textStyle',
                  attrs: {
                    fontSize: hostileObj,
                    fontFamily: hostileObj,
                    color: '#112233',
                    backgroundColor: hostileObj,
                  },
                },
              ],
            },
          ],
        },
      ],
    } as unknown as TipTapNode;

    const file = new File(
      [JSON.stringify({ version: '0.4', title: 'Hostile Style Attrs', doc: hostileStyleDoc, comments: [] })],
      'hostile-style.openwrite.json',
      { type: 'application/json' },
    );

    const outcome = await readImportedFile(file, () => true);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.file.content.kind !== 'json') return;

    const sanitized = outcome.file.content.doc;
    const heading = sanitized.content?.[0];
    expect(heading?.attrs?.level).toBeUndefined();
    expect(heading?.attrs?.textAlign).toBeUndefined();
    expect(heading?.attrs?.lineHeight).toBeUndefined();

    const para = sanitized.content?.[1];
    expect(para?.attrs?.textAlign).toBeUndefined();
    expect(para?.attrs?.lineHeight).toBeUndefined();

    const textStyleMark = para?.content?.[0]?.marks?.[0];
    expect(textStyleMark?.attrs?.fontSize).toBeUndefined();
    expect(textStyleMark?.attrs?.fontFamily).toBeUndefined();
    expect(textStyleMark?.attrs?.backgroundColor).toBeUndefined();
    expect(textStyleMark?.attrs?.color).toBe('#112233');

    // Serializing the sanitized document must never throw TypeError.
    const html = jsonToStandaloneHtml('Hostile Style Attrs', sanitized);
    expect(html).toContain('Safe heading');
    expect(html).toContain('Styled text');
    expect(html).toContain('#112233');
    const md = jsonToMarkdown(sanitized);
    expect(md).toContain('Safe heading');
    expect(md).toContain('Styled text');
  });
});

function assertHardenedCsp(csp: string) {
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("base-uri 'none'");
  expect(csp).toContain("form-action 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("img-src 'self' data:");
  expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  expect(csp).toContain("connect-src 'self'");
}

describe('Build Content-Security-Policy hardening (#70)', () => {
  it('enforces base-uri, form-action, and object-src none directives in vite.config.ts and built dist/index.html when present', () => {
    const viteConfig = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
    const metaMatch = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(viteConfig);
    expect(metaMatch).not.toBeNull();
    assertHardenedCsp(metaMatch![1]);

    const builtHtmlPath = path.resolve('dist', 'index.html');
    if (fs.existsSync(builtHtmlPath)) {
      const builtHtml = fs.readFileSync(builtHtmlPath, 'utf8');
      const builtMeta = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(builtHtml);
      expect(builtMeta, 'built dist/index.html CSP meta tag').not.toBeNull();
      assertHardenedCsp(builtMeta![1]);
    }
  });
});
