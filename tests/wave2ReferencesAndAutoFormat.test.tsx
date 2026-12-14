// @vitest-environment happy-dom
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { StatusBar } from '../src/components/StatusBar';
import { buildExportFile } from '../src/core/documentExport';
import { DEFAULT_PAGE_SETUP } from '../src/core/pageSetup';
import { paginateHtmlBlocks, splitTopLevelHtmlBlocks } from '../src/core/pagination';
import {
  countCitationsInDoc,
  createBlankSource,
  docHasBibliographyNode,
  formatBibliographyEntry,
  normalizeSources,
  resolveBibliographyInHtml,
} from '../src/core/sources';
import { applyTableAutoFormat, TABLE_AUTOFORMAT_PRESETS } from '../src/core/tableAutoFormat';
import { Bibliography } from '../src/extensions/bibliography';
import { Citation } from '../src/extensions/citation';
import { FootnoteExtension } from '../src/extensions/footnote';
import { TableCell, TableHeader } from '../src/extensions/tableCell';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';
import type { DocumentSource, TipTapNode } from '../src/types/document';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('Wave 2: Sources Manager, Citations, Bibliography, Footnotes & Table AutoFormat', () => {
  it('normalizes sources, deduplicates citation keys, and rejects unsafe URLs', () => {
    const first = createBlankSource([], {
      author: 'Knuth, Donald E.',
      title: 'The TeXbook',
      year: '1984',
      publisher: 'Addison-Wesley',
      url: 'https://example.org/texbook',
    });
    const second = createBlankSource([first], {
      author: 'Knuth, Donald E.',
      title: 'Computers & Typesetting',
      year: '1984',
      url: 'javascript:alert(1)',
    });
    expect(first.citationKey).toBe('knuth1984');
    expect(second.citationKey).toBe('knuth19842');
    expect(second.url).toBe('');

    const normalized = normalizeSources([
      { id: 'bad id!', citationKey: 'A&B 2025', author: 'Ada', title: 'Notes', url: 'http://localhost/x' },
      null,
    ]);
    expect(normalized).toHaveLength(1);
    expect(normalized[0].citationKey).toBe('AB2025');
    expect(normalized[0].url).toBe('http://localhost/x');
  });

  it('inserts, updates, and removes footnotes via FootnoteExtension commands', () => {
    const editor = new Editor({
      extensions: [StarterKit, FootnoteExtension],
      content: '<p>Body paragraph.</p>',
    });

    expect(editor.commands.setTextSelection(6)).toBe(true);
    expect(editor.commands.insertFootnote({ kind: 'footnote', text: 'Initial note' })).toBe(true);
    let json = editor.getJSON() as TipTapNode;
    const listNode = json.content?.find((n) => n.type === 'footnotesList');
    const noteId = String(listNode?.content?.[0]?.attrs?.id ?? '');
    expect(noteId).not.toBe('');

    expect(editor.commands.updateFootnoteText(noteId, 'Updated note body')).toBe(true);
    json = editor.getJSON() as TipTapNode;
    const updatedText = json.content
      ?.find((n) => n.type === 'footnotesList')
      ?.content?.[0]?.content?.[0]?.content?.[0]?.text;
    expect(updatedText).toBe('Updated note body');

    expect(editor.commands.removeFootnoteById(noteId)).toBe(true);
    json = editor.getJSON() as TipTapNode;
    expect(json.content?.some((n) => n.type === 'footnotesList')).toBe(false);
    editor.destroy();
  });

  it('exports citations and bibliography consistently across DOCX, ODT, PDF, HTML, and Markdown', async () => {
    const sources: DocumentSource[] = [
      {
        id: 'src_knuth',
        citationKey: 'knuth1984',
        author: 'Donald E. Knuth',
        title: 'Literate Programming',
        year: '1984',
        publisher: 'Stanford University',
        url: 'https://example.org/literate',
      },
    ];

    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Research Paper' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Structured prose matters ' },
            { type: 'citation', attrs: { sourceId: 'src_knuth', citationKey: 'knuth1984', label: 'Literate Programming' } },
            { type: 'text', text: '.' },
          ],
        },
        { type: 'bibliography', attrs: { title: 'References' } },
      ],
    };

    expect(docHasBibliographyNode(doc)).toBe(true);
    expect(countCitationsInDoc(doc).get('id:src_knuth')).toBe(1);
    expect(formatBibliographyEntry(sources[0])).toContain('[knuth1984] Donald E. Knuth (1984). Literate Programming.');

    const resolvedHtml = resolveBibliographyInHtml('<div data-ow-bibliography="" data-bibliography-title="References"></div>', sources);
    expect(resolvedHtml).toContain('References');
    expect(resolvedHtml).toContain('[knuth1984]');
    const blocks = splitTopLevelHtmlBlocks(resolvedHtml);
    expect(blocks).toHaveLength(1);
    expect(paginateHtmlBlocks(blocks, DEFAULT_PAGE_SETUP)).toHaveLength(1);

    for (const format of ['docx', 'odt', 'pdf', 'html', 'markdown'] as const) {
      const file = await buildExportFile({
        format,
        title: 'Paper',
        doc,
        comments: [],
        pageSetup: DEFAULT_PAGE_SETUP,
        author: 'Reviewer',
        sources,
      });
      expect(file.blob.size).toBeGreaterThan(100);
      if (format === 'html' || format === 'markdown') {
        const text = await file.blob.text();
        expect(text).toContain('[knuth1984]');
        expect(text).toContain('Literate Programming');
      }
      if (format === 'pdf') {
        const pdfText = new TextDecoder('latin1').decode(await file.blob.arrayBuffer());
        expect(pdfText).toContain('[knuth1984]');
        expect(pdfText).toContain('Literate Programming');
      }
    }
  });

  it('applies Table AutoFormat presets across header and body cells in one step', () => {
    const editor = new Editor({
      extensions: [StarterKit, Table, TableRow, TableHeader, TableCell],
      content: `
        <table>
          <tr><th>Col A</th><th>Col B</th></tr>
          <tr><td>R1A</td><td>R1B</td></tr>
          <tr><td>R2A</td><td>R2B</td></tr>
        </table>
      `,
    });

    expect(editor.commands.setTextSelection(4)).toBe(true);
    expect(TABLE_AUTOFORMAT_PRESETS.length).toBe(4);
    expect(applyTableAutoFormat(editor, 'forest-accent')).toBe(true);

    const table = (editor.getJSON() as TipTapNode).content?.[0];
    const headerCell = table?.content?.[0]?.content?.[0];
    const row1Cell = table?.content?.[1]?.content?.[0];
    const row2Cell = table?.content?.[2]?.content?.[0];

    expect(headerCell?.attrs?.background).toBe('#d8ebe4');
    expect(headerCell?.attrs?.borderColor).toBe('#1f5e4b');
    expect(row1Cell?.attrs?.background).toBe('#ffffff');
    expect(row2Cell?.attrs?.background).toBe('#f3f1ec');
    editor.destroy();
  });

  it('renders StatusBar live spellcheck quickfix pill and popover actions', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const onApplyProofFix = vi.fn();
    const onOpenProofing = vi.fn();
    const issue = {
      key: 'misspelling:teh',
      kind: 'misspelling' as const,
      from: 5,
      to: 8,
      text: 'teh',
      replacement: 'the',
    };

    const markup = renderToStaticMarkup(
      <I18nProvider>
        <StatusBar
          metrics={{ words: 12, characters: 60, charactersNoSpaces: 49, paragraphs: 1, readingMinutes: 1, estimatedPages: 1 }}
          mode="write"
          proofingIssuesCount={1}
          proofingLanguage="en"
          proofingIssues={[issue]}
          onApplyProofFix={onApplyProofFix}
          onOpenProofing={onOpenProofing}
          zoom={100}
          onZoomChange={vi.fn()}
          statusMessage=""
        />
      </I18nProvider>,
    );
    expect(markup).toContain('Fix: the');

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(() => {
      root.render(
        <I18nProvider>
          <StatusBar
            metrics={{ words: 12, characters: 60, charactersNoSpaces: 49, paragraphs: 1, readingMinutes: 1, estimatedPages: 1 }}
            mode="write"
            proofingIssuesCount={1}
            proofingLanguage="en"
            proofingIssues={[issue]}
            onApplyProofFix={onApplyProofFix}
            onOpenProofing={onOpenProofing}
            zoom={100}
            onZoomChange={vi.fn()}
            statusMessage=""
          />
        </I18nProvider>,
      );
    });

    const pill = host.querySelector('.ow-status-quickfix-pill') as HTMLButtonElement;
    expect(pill).not.toBeNull();
    await act(() => {
      pill.click();
    });
    expect(onApplyProofFix).toHaveBeenCalledWith(issue);

    await act(() => root.unmount());
    host.remove();
  });

  it('registers Citation and Bibliography extensions cleanly', () => {
    const editor = new Editor({
      extensions: [StarterKit, Citation, Bibliography],
      content: '<p>Start</p>',
    });
    expect(editor.commands.insertCitation({ sourceId: 's1', citationKey: 'smith2026' })).toBe(true);
    expect(editor.commands.insertBibliography({ title: 'Sources' })).toBe(true);
    const json = editor.getJSON() as TipTapNode;
    expect(JSON.stringify(json)).toContain('"type":"citation"');
    expect(JSON.stringify(json)).toContain('"type":"bibliography"');
    editor.destroy();
  });
});
