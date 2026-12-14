import { describe, expect, it } from 'vitest';
import { clampImageWidthPercent } from '../src/core/imageAttrs';
import {
  decodeHtmlEntities,
  hasUnsafeScheme,
  sanitizeImportedHtml,
} from '../src/core/htmlSanitizer';
import { sanitizeHtmlUrl } from '../src/core/htmlCodec';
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
