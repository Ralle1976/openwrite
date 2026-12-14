import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  importHtmlDocument,
  jsonToStandaloneHtml,
  sanitizeHtmlUrl,
  sanitizeImportedHtml,
} from '../src/core/htmlCodec';
import { SAMPLE_COMMENTS, SAMPLE_DOCUMENT_CONTENT } from '../src/core/defaultDocument';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { hasWhitespaceOnlyChange } from '../src/core/htmlText';
import type { TipTapNode } from '../src/types/document';

describe('Standalone HTML export and import round-trip (v0.2)', () => {
  it('exports a self-contained HTML5 document with editorial styles, tables, task lists, and margin notes', () => {
    const html = jsonToStandaloneHtml('Architecture Brief', SAMPLE_DOCUMENT_CONTENT, {
      comments: SAMPLE_COMMENTS,
      pageSetup: { ...DEFAULT_PAGE_SETUP, pageSize: 'Letter', orientation: 'landscape' },
    });

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<title>Architecture Brief</title>');
    expect(html).toContain('@page { size: letter landscape; margin: 0; }');
    expect(html).toContain('<h1 id="q4-local-first-architecture-brief">');
    expect(html).toContain('<table>');
    expect(html).toContain('<thead><tr><th>');
    expect(html).toContain('<ul data-type="taskList">');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('class="ow-margin-notes"');
    expect(html).toContain('[Open] Editorial Lead');
  });

  it('escapes HTML payloads and blocks unsafe javascript: URLs', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(sanitizeHtmlUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeHtmlUrl('https://example.com/docs')).toBe('https://example.com/docs');

    const xssDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: '<img src=x onerror=alert(1)>',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
            {
              type: 'text',
              text: 'Safe Link',
              marks: [{ type: 'link', attrs: { href: 'https://openwrite.example/spec' } }],
            },
          ],
        },
      ],
    };

    const html = jsonToStandaloneHtml('<script>xss</script>', xssDoc);
    expect(html).not.toContain('<script>xss</script>');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('<a href="https://openwrite.example/spec" rel="noopener noreferrer">Safe Link</a>');
  });

  it('round-trips exported standalone HTML back into TipTap-ready HTML and title', () => {
    const exported = jsonToStandaloneHtml('Round-Trip HTML Title', SAMPLE_DOCUMENT_CONTENT, {
      pageSetup: DEFAULT_PAGE_SETUP,
    });
    const imported = importHtmlDocument(exported, 'fallback-name.html');

    expect(imported.title).toBe('Round-Trip HTML Title');
    expect(imported.html).not.toContain('<style>');
    expect(imported.html).toContain('Q4 Local-First Architecture Brief');
    expect(imported.html).toContain('<ul data-type="taskList">');
    expect(imported.html).toContain('<li data-type="taskItem" data-checked="true">');
  });

  it('sanitizes untrusted imported HTML fragments', () => {
    const dirty = `
      <html><head><title>Imported Spec</title><style>body{color:red}</style></head>
      <body>
        <h1 onclick="evil()">Imported Spec</h1>
        <p><a href="javascript:alert(1)">Bad</a></p>
        <script>window.pwn = true;</script>
        <iframe src="https://evil.example"></iframe>
      </body></html>
    `;
    const clean = sanitizeImportedHtml(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<style');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('onclick=');
    expect(clean).not.toContain('javascript:');

    const imported = importHtmlDocument(dirty, 'spec.html');
    expect(imported.title).toBe('Imported Spec');
    expect(imported.html).toContain('<h1>Imported Spec</h1>');
  });
});

describe('tracked changes that carry only whitespace', () => {
  it('recognises a change whose text is whitespace only', () => {
    expect(hasWhitespaceOnlyChange('<p><del data-change-id="c-1"> </del>pairs</p>')).toBe(true);
    expect(hasWhitespaceOnlyChange('<p>text <ins data-change-id="c-2">  </ins>more</p>')).toBe(true);
    expect(
      hasWhitespaceOnlyChange('<p><del data-change-id="c-3"><span style="color: red"> </span></del>x</p>'),
    ).toBe(true);
  });

  it('leaves every other document alone', () => {
    expect(hasWhitespaceOnlyChange('<p>plain text</p>')).toBe(false);
    expect(hasWhitespaceOnlyChange('<p><del data-change-id="c-1">word</del></p>')).toBe(false);
    expect(hasWhitespaceOnlyChange('<p><ins data-change-id="c-1"> </ins>and <del>a</del></p>')).toBe(true);
    expect(hasWhitespaceOnlyChange('')).toBe(false);
  });
});
