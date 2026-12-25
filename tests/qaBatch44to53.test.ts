// @vitest-environment happy-dom
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSchema, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import { RibbonTableTab } from '../src/components/ribbon/TableTab';
import { parseDocToParagraphs } from '../src/core/docCompare';
import { sanitizeHtmlUrl } from '../src/core/htmlSanitizer';
import { importMarkdownDocument, jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import { frontMatterOf, readFrontMatter } from '../src/core/markdownEscape';
import { applyFormula, parseCellValue, sortTable } from '../src/core/tableCalc';
import { I18nProvider, LOCALE_STORAGE_KEY } from '../src/i18n/context';
import type { TipTapNode } from '../src/types/document';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tableSchema = getSchema([StarterKit, Table, TableRow, TableHeader, TableCell]);

const cell = (text: string) => ({
  type: 'tableCell',
  content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
});
const headerCell = (text: string) => ({
  type: 'tableHeader',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

function cellPositions(doc: ProseMirrorNode): number[] {
  const positions: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') positions.push(pos);
    return true;
  });
  return positions;
}

function caretState(doc: ProseMirrorNode, index: number): EditorState {
  const pos = cellPositions(doc)[index];
  return EditorState.create({
    schema: tableSchema,
    doc,
    selection: TextSelection.near(doc.resolve(pos + 2)),
  });
}

function recordingEditor(state: EditorState) {
  const dispatched: Transaction[] = [];
  const focus = vi.fn(() => true);
  const editor = {
    state,
    can: () => ({ splitCell: () => false }),
    commands: { focus },
    view: {
      nodeDOM: () => null,
      domAtPos: () => ({ node: document.body, offset: 0 }),
      dispatch: (tr: Transaction) => {
        dispatched.push(tr);
      },
    },
  } as unknown as Editor;
  return { editor, dispatched, focus };
}

function rowTexts(doc: ProseMirrorNode): string[][] {
  const rows: string[][] = [];
  doc.descendants((node) => {
    if (node.type.name === 'tableRow') rows.push(node.content.content.map((c) => c.textContent));
    return true;
  });
  return rows;
}

describe('QA Batch #44-#53 regressions', () => {
  it('#44: English thousands separators parse as full numbers in formulas and sorting', () => {
    expect(parseCellValue('1,234', 'en')).toBe(1234);
    expect(parseCellValue('1,234,567', 'en')).toBe(1234567);
    expect(parseCellValue('10,000', 'en')).toBe(10000);
    expect(parseCellValue('(1,234)', 'en')).toBe(-1234);
    expect(parseCellValue('$1,234', 'en')).toBe(1234);

    // German decimal vs thousands still hold.
    expect(parseCellValue('1,234', 'de')).toBe(1.234);
    expect(parseCellValue('1.234', 'de')).toBe(1234);
    expect(parseCellValue('1.234', 'en')).toBe(1.234);

    // Ungrouped multi-separator strings (versions, German dates) are not numbers.
    expect(parseCellValue('1.2.3', 'en')).toBeNull();
    expect(parseCellValue('24.12.2024', 'de')).toBeNull();

    const doc = tableSchema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [headerCell('Amount')] },
            { type: 'tableRow', content: [cell('1,234')] },
            { type: 'tableRow', content: [cell('2,345')] },
            { type: 'tableRow', content: [cell('')] },
          ],
        },
      ],
    });
    const { editor, dispatched } = recordingEditor(caretState(doc, 3));
    expect(applyFormula(editor, 'SUM', 'en')).toBe(true);
    expect(rowTexts(dispatched[0].doc)[3][0]).toBe('3579');

    // Sorting respects grouped thousands values instead of truncating at the comma.
    const sortDoc = tableSchema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [headerCell('Amount')] },
            { type: 'tableRow', content: [cell('99,999')] },
            { type: 'tableRow', content: [cell('1,234')] },
            { type: 'tableRow', content: [cell('10,000')] },
          ],
        },
      ],
    });
    const sortRec = recordingEditor(caretState(sortDoc, 1));
    expect(sortTable(sortRec.editor, 0, 'asc', 'en')).toBe(true);
    expect(rowTexts(sortRec.dispatched[0].doc).slice(1).map((r) => r[0])).toEqual([
      '1,234',
      '10,000',
      '99,999',
    ]);
  });

  it('#46: Paged Preview and @media print clear the 96px cell floor so wide tables fit the page', () => {
    const printCss = fs.readFileSync(path.resolve('src/styles/print.css'), 'utf8');
    expect(printCss).toMatch(/\.ow-page-body\.ow-prose\.ProseMirror th,\s*\.ow-page-body\.ow-prose\.ProseMirror td\s*\{[^}]*min-width:\s*0;/);
    expect(printCss).toMatch(/\.ow-page-body\.ow-prose\.ProseMirror table\s*\{[^}]*max-width:\s*100%;/);

    const mediaPrintCss = fs.readFileSync(path.resolve('src/styles/mediaPrint.css'), 'utf8');
    expect(mediaPrintCss).toMatch(/\.ow-page-card td\s*\{[^}]*min-width:\s*0;/);
  });

  it('#48: Markdown front matter quotes titles starting with YAML indicators', () => {
    const indicatorTitles = [
      '*Q4 Report*',
      '& Co',
      '!wichtig',
      '> Zitat',
      '| Pipe',
      '% Prozent',
      '@User',
      '- Liste',
      '[Liste]',
      '{Json}',
      '`code`',
      '? Frage',
      ', Komma',
      '~ Tilde',
      'true',
      'null',
    ];

    for (const title of indicatorTitles) {
      const fm = frontMatterOf(title);
      expect(fm).not.toBeNull();
      // Quoted YAML scalar starts and ends with double quotes.
      expect(fm).toMatch(/^---\ntitle: ".*"\n---$/);
      expect(readFrontMatter(`${fm}\n\nBody\n`).frontmatterTitle).toBe(title);
    }

    // Ordinary plain titles remain unquoted.
    expect(frontMatterOf('Quarterly report')).toBe('---\ntitle: Quarterly report\n---');
  });

  it('#49: inline code spans containing backticks use longer CommonMark fences and survive round-trip', () => {
    const cases = [
      'use `cmd` here',
      '`cmd`',
      'a `` b',
      ' padded ',
    ];

    for (const codeText of cases) {
      const doc: TipTapNode = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: codeText, marks: [{ type: 'code' }] }],
          },
        ],
      };

      const md = jsonToMarkdown(doc);
      const html = markdownToHtml(md);
      const parsed = new DOMParser().parseFromString(html, 'text/html');
      const codes = parsed.querySelectorAll('code');
      expect(codes).toHaveLength(1);
      expect(codes[0].textContent).toBe(codeText);
    }

    // Also survives inside a GFM table cell.
    const tableDoc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [headerCell('Command')] },
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'use `cmd` here', marks: [{ type: 'code' }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const tableMd = jsonToMarkdown(tableDoc);
    expect(tableMd).toContain('| ``use `cmd` here`` |');
    const tableHtml = markdownToHtml(tableMd);
    const parsedTable = new DOMParser().parseFromString(tableHtml, 'text/html');
    expect(parsedTable.querySelector('td code')?.textContent).toBe('use `cmd` here');
  });

  it('#50: relative image paths survive Markdown export while unsafe schemes stay blocked', () => {
    expect(sanitizeHtmlUrl('img.png', true)).toBe('img.png');
    expect(sanitizeHtmlUrl('./assets/fig 1.png', true)).toBe('./assets/fig 1.png');
    expect(sanitizeHtmlUrl('../images/chart.webp', true)).toBe('../images/chart.webp');
    expect(sanitizeHtmlUrl('javascript:alert(1)', true)).toBe('');
    expect(sanitizeHtmlUrl('vbscript:msgbox(1)', true)).toBe('');
    expect(sanitizeHtmlUrl('data:text/html;base64,PHNjcmlwdD4=', true)).toBe('');
    expect(sanitizeHtmlUrl('file:///etc/passwd', true)).toBe('');
    expect(sanitizeHtmlUrl('\\\\server\\share\\img.png', true)).toBe('');

    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: { src: 'img.png', alt: 'Bild' },
        },
      ],
    };
    const md = jsonToMarkdown(doc);
    expect(md.trim()).toBe('![Bild](img.png)');

    const imported = importMarkdownDocument(md, 'doc.md');
    expect(imported.html).toContain('src="img.png"');
    expect(imported.html).toContain('alt="Bild"');
  });

  it('#51: Document Compare strips YAML front matter instead of turning it into a heading', async () => {
    const md = '---\ntitle: Mein Bericht\n---\n\nErster Absatz\n';
    const file = new File([md], 'bericht.md', { type: 'text/markdown' });
    const paragraphs = await parseDocToParagraphs(file);

    expect(paragraphs.map((p) => [p.nodeType, p.text])).toEqual([
      ['paragraph', 'Erster Absatz'],
    ]);
  });

  it('#53: touchTargets.css elevates .ow-band-half and .ow-status-link to >=44x44px', () => {
    const touchCss = fs.readFileSync(path.resolve('src/styles/touchTargets.css'), 'utf8');
    expect(touchCss).toMatch(/\.ow-band-half\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/);
    expect(touchCss).toMatch(/\.ow-status-link\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/);
  });

  it('#53 mobile layout: keeps .ow-band-row-bar in vertical flow and avoids statusbar-sized scroll-padding-bottom', () => {
    const editorCss = fs.readFileSync(path.resolve('src/styles/editor.css'), 'utf8');
    const responsiveCss = fs.readFileSync(path.resolve('src/styles/responsive.css'), 'utf8');
    const phoneCss = fs.readFileSync(path.resolve('src/styles/phone.css'), 'utf8');

    expect(editorCss).not.toMatch(/scroll-padding-bottom:\s*calc\(var\(--ow-statusbar-h/);
    expect(phoneCss).not.toMatch(/scroll-padding-bottom:\s*calc\(var\(--ow-statusbar-h/);
    expect(responsiveCss).toMatch(/\.ow-band-row-bar\s*\{[^}]*top:\s*auto;/);
    expect(responsiveCss).toMatch(/\.ow-canvas-scroll\.has-open-band\s*>\s*\.ow-find-bar\s*\{[^}]*width:\s*100%;/);
    expect(phoneCss).toMatch(/\.ow-band-row-bar\s*\{[^}]*top:\s*auto;/);
  });
});

describe('QA Batch #47 & #52 Ribbon TableTab formula menu and focus', () => {
  let host: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(async () => {
    if (root) {
      await act(() => root!.unmount());
      root = null;
    }
    host?.remove();
    host = null;
    localStorage.clear();
  });

  it('#47 & #52: ribbon formula menu starts closed, toggles on click, closes on Escape/selection, and restores focus to editor', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    const doc = tableSchema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [headerCell('Val')] },
            { type: 'tableRow', content: [cell('1,234')] },
            { type: 'tableRow', content: [cell('2,345')] },
            { type: 'tableRow', content: [cell('')] },
          ],
        },
      ],
    });
    const { editor, dispatched, focus } = recordingEditor(caretState(doc, 3));

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    await act(() => {
      root!.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(RibbonTableTab, { editor }),
        ),
      );
    });

    // #47: Menu is closed by default (not expanded over ruler/document).
    expect(host.querySelector('.ow-tool-dropdown-menu')).toBeNull();
    const trigger = host.querySelector('.ow-tool-dropdown > button[aria-haspopup="true"]') as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    // Open on click.
    await act(() => {
      trigger.click();
    });
    expect(host.querySelector('.ow-tool-dropdown-menu')).not.toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    // Escape closes the menu.
    await act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(host.querySelector('.ow-tool-dropdown-menu')).toBeNull();

    // Reopen and pick SUM(ABOVE) -> computes formula, closes menu, returns focus to editor (#52).
    await act(() => {
      trigger.click();
    });
    const sumBtn = host.querySelector('.ow-tool-dropdown-item') as HTMLButtonElement;
    expect(sumBtn).not.toBeNull();
    await act(() => {
      sumBtn.click();
    });

    expect(host.querySelector('.ow-tool-dropdown-menu')).toBeNull();
    expect(dispatched).toHaveLength(1);
    expect(rowTexts(dispatched[0].doc)[3][0]).toBe('3579');
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
