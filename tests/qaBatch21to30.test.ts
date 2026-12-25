import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getSchema, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import JSZip from 'jszip';
import { resolveCleanDoc } from '../src/core/cleanExport';
import { exportDocxBytes } from '../src/core/docxExport';
import { importMarkdownDocument, jsonToMarkdown, markdownToHtml } from '../src/core/markdown';
import {
  anchorCellColumn,
  applyFormula,
  canApplyFormula,
  parseCellValue,
  sortTable,
} from '../src/core/tableCalc';
import type { TipTapNode } from '../src/types/document';

const deletion = {
  type: 'deletion',
  attrs: { changeId: 'c-1', author: 'Ada', date: '2026-12-07T00:00:00.000Z' },
};

const paragraph = (text: string): TipTapNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

describe('QA Batch #21-#30 regressions', () => {
  it('#21: a hard break inside a table cell is written as <br> and the row survives', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [paragraph('Head')] },
                { type: 'tableHeader', content: [paragraph('Second')] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    {
                      type: 'paragraph',
                      content: [
                        { type: 'text', text: 'Line one' },
                        { type: 'hardBreak' },
                        { type: 'text', text: 'Line two' },
                      ],
                    },
                  ],
                },
                { type: 'tableCell', content: [paragraph('Tail')] },
              ],
            },
          ],
        },
      ],
    };

    const md = jsonToMarkdown(doc);
    expect(md).toContain('| Line one<br>Line two | Tail |');
    expect(md.split('\n').filter((line) => line.startsWith('|'))).toHaveLength(3);

    const html = markdownToHtml(md);
    expect(html).toContain('<table');
    expect(html).toContain('<br');
    expect(html).toContain('Line two');
  });

  it('#22: plain text that looks like Markdown is escaped and comes back as text', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        paragraph('*shouting*'),
        paragraph('# not a heading'),
        paragraph('1. item'),
        paragraph('> quote'),
        paragraph('[link]'),
      ],
    };

    const md = jsonToMarkdown(doc);
    expect(md).toContain('\\*shouting\\*');
    expect(md).toContain('\\# not a heading');
    expect(md).toContain('1\\. item');
    expect(md).toContain('\\> quote');
    expect(md).toContain('\\[link\\]');

    const html = markdownToHtml(md);
    expect(html).not.toContain('<em>');
    expect(html).not.toContain('<h1');
    expect(html).not.toContain('<ol');
    expect(html).not.toContain('<blockquote');
    expect(html).not.toContain('<a ');
    expect(html).toContain('*shouting*');
    expect(html).toContain('# not a heading');
  });

  it('#23: clean export drops a hard break whose deletion is tracked', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Line one' },
            { type: 'hardBreak', marks: [deletion] },
            { type: 'text', text: 'Line two' },
          ],
        },
      ],
    };

    expect(JSON.stringify(resolveCleanDoc(doc))).not.toContain('hardBreak');

    const clean = await exportDocxBytes('Clean', resolveCleanDoc(doc));
    const cleanXml = await readPart(clean, 'word/document.xml');
    expect(cleanXml).not.toContain('<w:br/>');
    expect(cleanXml).toContain('Line one');
    expect(cleanXml).toContain('Line two');

    // The file with the markup keeps the break as the tracked change it is.
    const tracked = await readPart(await exportDocxBytes('Tracked', doc), 'word/document.xml');
    expect(tracked).toContain('<w:del');
    expect(tracked).toContain('<w:br/>');
  });

  it('#24: the heading styles of the DOCX are bold and in the text colour', async () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'One' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Two' }] },
        { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Three' }] },
      ],
    };

    const bytes = await exportDocxBytes('Headings', doc);
    const styles = await readPart(bytes, 'word/styles.xml');
    const document = await readPart(bytes, 'word/document.xml');

    for (const level of [1, 2, 3]) {
      const block = styles.match(new RegExp(`w:styleId="Heading${level}"[\\s\\S]*?</w:style>`))?.[0] ?? '';
      expect(block).toContain('<w:b/>');
      expect(block).toContain('w:val="1C1917"');
    }
    expect(styles).not.toContain('2E74B5');
    // A run without a weight of its own must not override the style.
    expect(document).not.toContain('<w:b w:val="false"/>');
  });

  it('#25: the Markdown export carries the document title in its front matter', () => {
    const doc: TipTapNode = { type: 'doc', content: [paragraph('Body text.')] };

    const md = jsonToMarkdown(doc, [], [], 'Quarterly report');
    expect(md.startsWith('---\ntitle: Quarterly report\n---\n\n')).toBe(true);
    expect(importMarkdownDocument(md, 'ignored.md').title).toBe('Quarterly report');

    const quoted = jsonToMarkdown(doc, [], [], 'Report: "A"');
    expect(importMarkdownDocument(quoted, 'ignored.md').title).toBe('Report: "A"');

    // Without a title the file stays the body alone.
    expect(jsonToMarkdown(doc).startsWith('Body text.')).toBe(true);
  });
});

const tableSchema = getSchema([StarterKit, Table, TableRow, TableHeader, TableCell]);

const cell = (text: string) => ({
  type: 'tableCell',
  content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
});
const headerCell = (text: string) => ({
  type: 'tableHeader',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

/** Region/Q1 with a Total row below the numbers. */
const quarterTable = (withHeader: boolean) =>
  tableSchema.nodeFromJSON({
    type: 'doc',
    content: [
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: withHeader
              ? [headerCell('Region'), headerCell('Q1')]
              : [cell('Region'), cell('Q1')],
          },
          { type: 'tableRow', content: [cell('South'), cell('5')] },
          { type: 'tableRow', content: [cell('West'), cell('30')] },
          { type: 'tableRow', content: [cell('North'), cell('50')] },
          { type: 'tableRow', content: [cell('Total'), cell('')] },
        ],
      },
    ],
  });

function cellPositions(doc: ProseMirrorNode): number[] {
  const positions: number[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'tableCell' || node.type.name === 'tableHeader') positions.push(pos);
    return true;
  });
  return positions;
}

/** The state with the caret standing in the cell of the given index. */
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
  const editor = {
    state,
    view: {
      dispatch: (tr: Transaction) => {
        dispatched.push(tr);
      },
    },
  } as unknown as Editor;
  return { editor, dispatched };
}

function rowTexts(doc: ProseMirrorNode): string[][] {
  const rows: string[][] = [];
  doc.descendants((node) => {
    if (node.type.name === 'tableRow') rows.push(node.content.content.map((c) => c.textContent));
    return true;
  });
  return rows;
}

describe('QA Batch #26-#30 regressions', () => {
  it('#26: a formula works with the caret in the cell, and refuses a multi-cell selection', () => {
    const doc = quarterTable(true);
    // The empty Total cell is the last one; the caret stands in it.
    const { editor, dispatched } = recordingEditor(caretState(doc, 9));

    expect(canApplyFormula(editor)).toBe(true);
    expect(applyFormula(editor, 'SUM')).toBe(true);
    expect(rowTexts(dispatched[0].doc)[4][1]).toBe('85');
    dispatched[0].doc.check();

    const multi = recordingEditor(
      EditorState.create({
        schema: tableSchema,
        doc,
        selection: new CellSelection(
          doc.resolve(cellPositions(doc)[2]),
          doc.resolve(cellPositions(doc)[3]),
        ),
      }),
    );
    expect(canApplyFormula(multi.editor)).toBe(false);
    expect(applyFormula(multi.editor, 'SUM')).toBe(false);
    expect(multi.dispatched).toHaveLength(0);
  });

  it('#27: sorting uses the column of the caret', () => {
    const doc = quarterTable(true);
    // A cell of the Q1 column.
    const { editor, dispatched } = recordingEditor(caretState(doc, 3));

    expect(anchorCellColumn(editor)).toBe(1);
    expect(sortTable(editor, anchorCellColumn(editor), 'asc')).toBe(true);
    expect(rowTexts(dispatched[0].doc).map((row) => row[0])).toEqual([
      'Region',
      'Total',
      'South',
      'West',
      'North',
    ]);
  });

  it('#28: a table without a header row counts its first row', () => {
    const doc = quarterTable(false);
    const { editor, dispatched } = recordingEditor(caretState(doc, 9));

    expect(applyFormula(editor, 'SUM')).toBe(true);
    expect(rowTexts(dispatched[0].doc)[4][1]).toBe('85');

    const counted = recordingEditor(caretState(doc, 9));
    expect(applyFormula(counted.editor, 'COUNT')).toBe(true);
    expect(rowTexts(counted.dispatched[0].doc)[4][1]).toBe('3');
  });

  it('#29: cell numbers are parsed the way a table writes them', () => {
    expect(parseCellValue('1,234.56')).toBe(1234.56);
    expect(parseCellValue('1.234,56', 'de')).toBe(1234.56);
    expect(parseCellValue('12,50 €', 'de')).toBe(12.5);
    expect(parseCellValue('-5')).toBe(-5);
    expect(parseCellValue('(5)')).toBe(-5);
    expect(parseCellValue('Q1')).toBeNull();
    expect(parseCellValue('10x')).toBeNull();
    expect(parseCellValue('2024-03-01')).toBeNull();
    expect(parseCellValue('')).toBeNull();
  });

  it('#29: results are written in the notation of the UI language', () => {
    const sumOf = (values: string[], locale: 'en' | 'de') => {
      // One column: the values above, the empty cell the result goes into.
      const doc = tableSchema.nodeFromJSON({
        type: 'doc',
        content: [
          {
            type: 'table',
            content: [
              { type: 'tableRow', content: [headerCell('Value')] },
              ...values.map((value) => ({ type: 'tableRow', content: [cell(value)] })),
              { type: 'tableRow', content: [cell('')] },
            ],
          },
        ],
      });
      const last = cellPositions(doc).length - 1;
      const { editor, dispatched } = recordingEditor(caretState(doc, last));
      return {
        ok: applyFormula(editor, 'SUM', locale),
        text: rowTexts(dispatched[0]?.doc ?? doc).at(-1)?.[0],
      };
    };

    expect(sumOf(['1,234.56', '2'], 'en')).toEqual({ ok: true, text: '1236.56' });
    expect(sumOf(['1.234,56', '2'], 'de')).toEqual({ ok: true, text: '1.236,56' });
    expect(sumOf(['12,50 €', '7,90 €'], 'de')).toEqual({ ok: true, text: '20,40' });
    expect(sumOf(['-5', '(5)', '10'], 'en')).toEqual({ ok: true, text: '0' });
    // Texts with digits and dates are no numbers: there is nothing to add up.
    expect(sumOf(['Q1', 'Q2', 'Q3'], 'en').ok).toBe(false);
    expect(sumOf(['2024-03-01', '2023-12-24'], 'en').ok).toBe(false);
  });

  it('#29: sorting a column of ISO dates orders them by date', () => {
    const doc = tableSchema.nodeFromJSON({
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [headerCell('Date')] },
            { type: 'tableRow', content: [cell('2024-03-01')] },
            { type: 'tableRow', content: [cell('2023-12-24')] },
            { type: 'tableRow', content: [cell('2024-01-15')] },
          ],
        },
      ],
    });
    const { editor, dispatched } = recordingEditor(caretState(doc, 1));

    expect(sortTable(editor, anchorCellColumn(editor), 'asc')).toBe(true);
    expect(rowTexts(dispatched[0].doc).slice(1).map((row) => row[0])).toEqual([
      '2023-12-24',
      '2024-01-15',
      '2024-03-01',
    ]);
  });

  it('#30: a table without widths sizes its columns by content and scrolls its wrapper', () => {
    const css = fs.readFileSync(path.resolve('src/styles/prose.css'), 'utf8');
    expect(css).toMatch(/table:not\(\[data-ow-resized\]\)\s*\{\s*table-layout:\s*auto;/);
    expect(css).toMatch(/\.ow-prose\.ProseMirror th,\s*\.ow-prose\.ProseMirror td\s*\{[^}]*min-width:\s*96px;/);
    const wrapper = fs.readFileSync(path.resolve('src/styles/editorChrome-panels.css'), 'utf8');
    expect(wrapper).toMatch(/\.tableWrapper\s*\{[^}]*overflow-x:\s*auto;/);
  });
});

async function readPart(bytes: Uint8Array, name: string): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const file = zip.file(name);
  if (!file) throw new Error(`${name} is missing from the package`);
  return file.async('string');
}
