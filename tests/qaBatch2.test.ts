import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { applyDocxFootnoteMarkers, applyDocxNotes } from '../src/core/docxNotesImport';
import { importHtmlDocument, jsonToStandaloneHtml } from '../src/core/htmlCodec';
import { deCore } from '../src/i18n/de.core';
import { enCore } from '../src/i18n/en.core';
import { exportDocxBytes } from '../src/core/docxCodec';
import { exportOdtBytes } from '../src/core/odtCodec';
import { escapeXml, parseXml } from '../src/core/odtXml';
import { buildMetaXml } from '../src/core/odtExport/serializeHelpers';
import { sanitizeFilename } from '../src/core/exportHelpers';
import { importMarkdownDocument, jsonToMarkdown } from '../src/core/markdown';
import type { DocumentComment, TipTapNode } from '../src/types/document';

describe('QA Batch v2 (#11-#20)', () => {
  it('#11 imports DOCX footnotes with negative ids', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r><w:r><w:footnoteReference w:id="-1"/></w:r></w:p></w:body></w:document>',
    );
    zip.file(
      'word/footnotes.xml',
      '<?xml version="1.0" encoding="UTF-8"?><w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:type="separator" w:id="-2"><w:p/></w:footnote><w:footnote w:id="-1"><w:p><w:r><w:t>Negative note</w:t></w:r></w:p></w:footnote></w:footnotes>',
    );
    const buf = await zip.generateAsync({ type: 'arraybuffer' });
    const marked = await applyDocxFootnoteMarkers(buf);
    expect(marked).not.toBeNull();
    const markedZip = await JSZip.loadAsync(marked!);
    const docXml = await markedZip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('[[OW-FN:-1]]');

    const applied = await applyDocxNotes('<p>Hello[[OW-FN:-1]]</p>', marked!);
    expect(applied.html).toContain('data-footnote-id="fn--1"');
    expect(applied.html).toContain('Negative note');
    expect(applied.html).not.toContain('[[OW-FN:-1]]');
  });

  it('#12 decodes HTML entities in imported HTML title', () => {
    const imported = importHtmlDocument(
      '<!doctype html><html><head><title>Q&amp;A Draft &mdash; Internal</title></head><body><p>Body</p></body></html>',
      'draft.html',
    );
    expect(imported.title).toBe('Q&A Draft \u2014 Internal');
  });

  it('#13 provides German and English import error translations', () => {
    expect(enCore['status.importFailed']).toBe('Import failed');
    expect(enCore['status.importInvalidJson']).toBe('Invalid OpenWrite JSON');
    expect(enCore['status.importFileTooLarge']).toBe('File too large');
    expect(deCore['status.importFailed']).toBe('Import fehlgeschlagen');
    expect(deCore['status.importInvalidJson']).toBe('Ungültiges OpenWrite-JSON');
    expect(deCore['status.importFileTooLarge']).toBe('Datei zu groß');
  });

  it('#14 does not duplicate endnotes part in DOCX [Content_Types].xml or rels', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Body' },
            { type: 'footnoteReference', attrs: { footnoteId: 'en-1', kind: 'endnote' } },
          ],
        },
        {
          type: 'footnotesList',
          content: [
            {
              type: 'footnote',
              attrs: { id: 'en-1', kind: 'endnote' },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Endnote text' }] }],
            },
          ],
        },
      ],
    };
    const bytes = await exportDocxBytes('Endnote Test', doc);
    const zip = await JSZip.loadAsync(bytes);
    const contentTypes = await zip.file('[Content_Types].xml')!.async('string');
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    expect(contentTypes.match(/PartName="\/word\/endnotes\.xml"/g)?.length).toBe(1);
    expect(rels.match(/relationships\/endnotes/g)?.length).toBe(1);
  });

  it('#15 strips XML 1.0 disallowed control characters in ODT and DOCX endnotes', async () => {
    expect(escapeXml('a\u000Bb\uFFFEc')).toBe('abc');
    const meta = buildMetaXml('Title\u000B\uFFFE', '', 'Author\u000C');
    expect(meta).not.toContain('\u000B');
    expect(meta).not.toContain('\uFFFE');
    expect(meta).not.toContain('\u000C');
    expect(parseXml(meta)).not.toBeNull();

    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Text\u000B\uFFFE' },
            { type: 'footnoteReference', attrs: { footnoteId: 'en-1', kind: 'endnote' } },
          ],
        },
        {
          type: 'footnotesList',
          content: [
            {
              type: 'footnote',
              attrs: { id: 'en-1', kind: 'endnote' },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Note\u000B\uFFFE' }] }],
            },
          ],
        },
      ],
    };
    const odtBytes = await exportOdtBytes('Ctrl\u000B', doc);
    const odtZip = await JSZip.loadAsync(odtBytes);
    const odtContent = await odtZip.file('content.xml')!.async('string');
    expect(odtContent).not.toContain('\u000B');
    expect(odtContent).not.toContain('\uFFFE');

    const docxBytes = await exportDocxBytes('Ctrl', doc);
    const docxZip = await JSZip.loadAsync(docxBytes);
    const endnotesXml = await docxZip.file('word/endnotes.xml')!.async('string');
    expect(endnotesXml).not.toContain('\u000B');
    expect(endnotesXml).not.toContain('\uFFFE');
    expect(endnotesXml).toContain('Note');
  });

  it('#16 preserves footnote references and comment anchors inside DOCX table cells', async () => {
    const comment: DocumentComment = {
      id: 'c1',
      author: 'Reviewer',
      text: 'Check cell',
      quote: 'CellNote',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolved: false,
    };
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    {
                      type: 'paragraph',
                      content: [
                        { type: 'text', text: 'CellNote', marks: [{ type: 'comment', attrs: { commentId: 'c1' } }] },
                        { type: 'footnoteReference', attrs: { footnoteId: 'fn-1', kind: 'footnote' } },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: 'footnotesList',
          content: [
            {
              type: 'footnote',
              attrs: { id: 'fn-1', kind: 'footnote' },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Table footnote' }] }],
            },
          ],
        },
      ],
    };
    const bytes = await exportDocxBytes('Table Notes', doc, [comment]);
    const zip = await JSZip.loadAsync(bytes);
    const docXml = await zip.file('word/document.xml')!.async('string');
    expect(docXml).toContain('<w:footnoteReference');
    expect(docXml).toContain('<w:commentRangeStart');
    expect(docXml).toContain('<w:commentRangeEnd');
  });

  it('#17 preserves comments inside ODT table cells', async () => {
    const comment: DocumentComment = {
      id: 'c1',
      author: 'Reviewer',
      text: 'Table comment',
      quote: 'CellText',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolved: false,
    };
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    {
                      type: 'paragraph',
                      content: [
                        { type: 'text', text: 'CellText', marks: [{ type: 'comment', attrs: { commentId: 'c1' } }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const bytes = await exportOdtBytes('ODT Table Comment', doc, [comment]);
    const zip = await JSZip.loadAsync(bytes);
    const contentXml = await zip.file('content.xml')!.async('string');
    expect(contentXml).toContain('<office:annotation');
    expect(contentXml).toContain('Table comment');
    expect(contentXml).toContain('<office:annotation-end');
  });

  it('#18 sanitizes reserved names, long titles, Unicode titles, and German umlauts', () => {
    expect(sanitizeFilename('CON')).toBe('con-file');
    expect(sanitizeFilename('NUL')).toBe('nul-file');
    expect(sanitizeFilename('COM1')).toBe('com1-file');
    expect(sanitizeFilename('LPT9')).toBe('lpt9-file');
    expect(sanitizeFilename('a'.repeat(300)).length).toBeLessThanOrEqual(120);
    expect(sanitizeFilename('Отчёт')).toBe('отчёт');
    expect(sanitizeFilename('日本語')).toBe('日本語');
    expect(sanitizeFilename('Σχέδιο')).toBe('σχέδιο');
    expect(sanitizeFilename('Grüße aus Köln')).toBe('gruesse-aus-koeln');
  });

  it('#19 renders footnote references and separate footnote entries in standalone HTML', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'First' },
            { type: 'footnoteReference', attrs: { footnoteId: 'fn-1', kind: 'footnote' } },
            { type: 'text', text: ' and second' },
            { type: 'footnoteReference', attrs: { footnoteId: 'fn-2', kind: 'footnote' } },
          ],
        },
        {
          type: 'footnotesList',
          content: [
            {
              type: 'footnote',
              attrs: { id: 'fn-1', kind: 'footnote' },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First note' }] }],
            },
            {
              type: 'footnote',
              attrs: { id: 'fn-2', kind: 'footnote' },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second note' }] }],
            },
          ],
        },
      ],
    };
    const html = jsonToStandaloneHtml('Footnotes', doc);
    expect(html).toContain('<sup class="ow-footnote-ref" data-footnote-id="fn-1" data-footnote-kind="footnote"><a href="#ow-fn-fn-1">1</a></sup>');
    expect(html).toContain('<sup class="ow-footnote-ref" data-footnote-id="fn-2" data-footnote-kind="footnote"><a href="#ow-fn-fn-2">2</a></sup>');
    expect(html).toContain('<section class="ow-footnotes" data-ow-footnotes="true">');
    expect(html.match(/class="ow-footnote"/g)?.length).toBe(2);
    expect(html).toContain('First note');
    expect(html).toContain('Second note');
  });

  it('#20 uses longer backtick fences in Markdown when code block contains triple backticks', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'codeBlock',
          attrs: { language: 'markdown' },
          content: [{ type: 'text', text: 'Example:\n```js\nconsole.log(1);\n```' }],
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'After code' }],
        },
      ],
    };
    const md = jsonToMarkdown(doc);
    expect(md).toContain('````markdown\nExample:\n```js\nconsole.log(1);\n```\n````');
    const reimported = importMarkdownDocument(md);
    expect(reimported.html).toContain('<pre><code class="language-markdown">');
    expect(reimported.html).toContain('After code');
  });
});
