import { describe, expect, it } from 'vitest';
import { getSchema, type CommandProps, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { EditorState, TextSelection, type Transaction } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import { changeCase, changeCaseCommand } from '../src/core/changeCase';
import {
  findMatchesInDoc,
  findMatchesInDocWithError,
  type SearchableDoc,
} from '../src/core/findReplace';
import { applyFormat, captureFormat, hasCapturedFormat } from '../src/core/formatPainter';
import {
  isMathRendererReady,
  renderMath,
  renderMathSync,
  validateLatex,
} from '../src/core/mathRender';
import {
  getDefaultColumns,
  normalizePageBorder,
  normalizePageColumns,
  normalizePageLayout,
  normalizePageWatermark,
} from '../src/core/pageLayout';
import { normalizePageSetup } from '../src/core/pageSetup';
import {
  anchorCellColumn,
  applyFormula,
  isHeaderRow,
  sortTable,
  type FormulaType,
} from '../src/core/tableCalc';
import { HeadingWithLayout, ParagraphWithLayout } from '../src/extensions/paragraphLayout';
import { TextStyle } from '../src/extensions/textStyle';
import type { PageColumns } from '../src/types/document';

/** An editor that records the transactions a command dispatches. */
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

function makeMockDoc(texts: string[]): SearchableDoc {
  return {
    descendants(cb) {
      let pos = 1;
      for (const text of texts) {
        cb({ isText: true, text }, pos);
        pos += text.length + 2;
      }
    },
  };
}

describe('Change Case', () => {
  it('rewrites the text in the chosen case', () => {
    expect(changeCase('open write', 'upper')).toBe('OPEN WRITE');
    expect(changeCase('OPEN Write', 'lower')).toBe('open write');
    expect(changeCase('the quick brown fox', 'title')).toBe('The Quick Brown Fox');
  });

  it('keeps the small words of a title lower, except the first and the last', () => {
    expect(changeCase('a tale of two cities', 'title')).toBe('A Tale of Two Cities');
    expect(changeCase('the end of the road', 'title')).toBe('The End of the Road');
  });

  it('keeps the whitespace and the apostrophes of the text', () => {
    expect(changeCase("don't  stop", 'title')).toBe("Don't  Stop");
  });

  it('changes the case of the selected text and leaves an empty selection alone', () => {
    const schema = getSchema([StarterKit]);
    const doc = schema.nodeFromJSON({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello world' }] }],
    });
    const state = EditorState.create({
      schema,
      doc,
      selection: TextSelection.create(doc, 1, 6),
    });
    const dispatched: Transaction[] = [];
    const props = {
      state,
      dispatch: (tr: Transaction) => {
        dispatched.push(tr);
      },
    } as unknown as CommandProps;

    expect(changeCaseCommand('upper')(props)).toBe(true);
    expect(dispatched[0].doc.textBetween(1, 6)).toBe('HELLO');

    const caret = {
      state: EditorState.create({ schema, doc, selection: TextSelection.create(doc, 3) }),
      dispatch: () => undefined,
    } as unknown as CommandProps;
    expect(changeCaseCommand('upper')(caret)).toBe(false);
  });
});

describe('Find & Replace modes', () => {
  const numbers = makeMockDoc(['Total: 42 and 420.']);
  const words = makeMockDoc(['and candy and']);

  it('finds every match of a regular expression', () => {
    expect(findMatchesInDoc(numbers, '\\d+', false, 'regex')).toEqual([
      { from: 8, to: 10 },
      { from: 15, to: 18 },
    ]);
  });

  it('reports a pattern the engine refuses instead of throwing', () => {
    expect(findMatchesInDocWithError(numbers, '(', false, 'regex')).toEqual({
      matches: [],
      error: 'Invalid regular expression',
    });
    expect(findMatchesInDoc(numbers, '(', false, 'regex')).toEqual([]);
  });

  it('matches whole words only', () => {
    expect(findMatchesInDoc(words, 'and', false, 'plain')).toHaveLength(3);
    expect(findMatchesInDoc(words, 'and', false, 'word')).toHaveLength(2);
  });

  it('honours matchCase in every mode', () => {
    expect(findMatchesInDoc(words, 'AND', false, 'word')).toHaveLength(2);
    expect(findMatchesInDoc(words, 'AND', true, 'word')).toHaveLength(0);
  });

  it('never returns a match without a range for a zero-width pattern', () => {
    expect(findMatchesInDoc(numbers, 'q*', false, 'regex')).toEqual([]);
  });
});

describe('Offline math renderer', () => {
  it('refuses to render synchronously before the renderer is loaded', () => {
    expect(isMathRendererReady()).toBe(false);
    expect(renderMathSync('x^2').error).toContain('KaTeX not loaded');
  });

  it('renders LaTeX to MathML and SVG without a network call', async () => {
    const result = await renderMath('\\frac{1}{2}');

    expect(result.error).toBeUndefined();
    expect(result.mathml).toContain('<math');
    expect(result.svg).toContain('<svg');
    expect(isMathRendererReady()).toBe(true);
    expect(renderMathSync('x^2').mathml).toContain('<math');
  });

  it('names the commands the supported subset does not carry', () => {
    expect(validateLatex('\\frac{1}{2} + \\alpha').valid).toBe(true);
    expect(validateLatex('\\notacommand').unsupported).toEqual(['\\notacommand']);
  });
});

describe('Page Layout Pro values', () => {
  it('keeps a column layout only when the setup names one', () => {
    expect(normalizePageSetup(undefined).columns).toBeUndefined();
    expect(normalizePageSetup({ pageSize: 'A5' }).columns).toBeUndefined();
    expect(normalizePageSetup({ columns: { count: 2, gapMm: 8, divider: true } }).columns).toEqual({
      count: 2,
      gapMm: 8,
      divider: true,
    });
  });

  it('refuses a column layout the page cannot print', () => {
    // A file may carry any count; the setup keeps only the ones a page prints.
    const foreign = { count: 4, gapMm: 6, divider: false } as unknown as PageColumns;

    expect(normalizePageColumns(foreign)).toBeUndefined();
    expect(normalizePageColumns({ count: 2, gapMm: 99, divider: false })).toBeUndefined();
    expect(normalizePageSetup({ columns: foreign }).columns).toBeUndefined();
  });

  it('normalizes the watermark and the page border, and refuses foreign values', () => {
    expect(normalizePageWatermark({ text: '  DRAFT  ', angle: 45.4, opacity: 0.155, color: '#ABC' })).toEqual({
      text: 'DRAFT',
      angle: 45,
      opacity: 0.16,
      color: '#abc',
    });
    expect(normalizePageBorder({ style: 'dashed', widthPt: 1.26, color: '#000000' })).toEqual({
      style: 'dashed',
      widthPt: 1.25,
      color: '#000000',
    });
    expect(normalizePageWatermark({ text: '   ' })).toBeUndefined();
    expect(normalizePageBorder({ style: 'double', widthPt: 1, color: '#000000' })).toBeUndefined();
  });

  it('reads only the layout values a setup carries', () => {
    expect(normalizePageLayout({ columns: { count: 3, gapMm: 4, divider: false } })).toEqual({
      columns: { count: 3, gapMm: 4, divider: false },
    });
    expect(normalizePageLayout({})).toEqual({});
    expect(getDefaultColumns()).toEqual({ count: 1, gapMm: 6, divider: false });
  });
});

const tableSchema = getSchema([StarterKit, Table, TableRow, TableHeader, TableCell]);

const cell = (text: string) => ({
  type: 'tableCell',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});
const headerCell = (text: string) => ({
  type: 'tableHeader',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

const tableDoc = tableSchema.nodeFromJSON({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'before' }] },
    {
      type: 'table',
      content: [
        { type: 'tableRow', content: [headerCell('Name'), headerCell('Amount')] },
        { type: 'tableRow', content: [cell('Beta'), cell('30')] },
        { type: 'tableRow', content: [cell('Alpha'), cell('10')] },
        { type: 'tableRow', content: [cell('Gamma'), cell('20')] },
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

/** The state with the cell of the given index selected. */
function tableState(index: number): EditorState {
  const pos = cellPositions(tableDoc)[index];
  return EditorState.create({
    schema: tableSchema,
    doc: tableDoc,
    selection: new CellSelection(tableDoc.resolve(pos), tableDoc.resolve(pos)),
  });
}

function rowTexts(doc: ProseMirrorNode): string[][] {
  const rows: string[][] = [];
  doc.descendants((node) => {
    if (node.type.name === 'tableRow') rows.push(node.content.content.map((c) => c.textContent));
    return true;
  });
  return rows;
}

describe('Table calculations', () => {
  it('sorts the data rows of the table under the selection and keeps its header', () => {
    const { editor, dispatched } = recordingEditor(tableState(3));

    expect(sortTable(editor, 0, 'asc')).toBe(true);
    expect(rowTexts(dispatched[0].doc)).toEqual([
      ['Name', 'Amount'],
      ['Alpha', '10'],
      ['Beta', '30'],
      ['Gamma', '20'],
    ]);
    dispatched[0].doc.check();
  });

  it('sorts a numeric column descending', () => {
    const { editor, dispatched } = recordingEditor(tableState(3));

    expect(sortTable(editor, 1, 'desc')).toBe(true);
    expect(rowTexts(dispatched[0].doc).map((row) => row[1])).toEqual(['Amount', '30', '20', '10']);
  });

  it('refuses to sort outside a table', () => {
    const { editor, dispatched } = recordingEditor(
      EditorState.create({ schema: tableSchema, doc: tableDoc }),
    );

    expect(sortTable(editor, 0, 'asc')).toBe(false);
    expect(dispatched).toHaveLength(0);
  });

  it('computes the formulas of a cell from the cells above it, header aside', () => {
    const expected: Record<FormulaType, string> = {
      SUM: '40',
      AVERAGE: '20',
      COUNT: '2',
      MIN: '10',
      MAX: '30',
    };

    for (const [formula, text] of Object.entries(expected)) {
      const { editor, dispatched } = recordingEditor(tableState(7));

      expect(applyFormula(editor, formula as FormulaType)).toBe(true);
      expect(rowTexts(dispatched[0].doc)[3][1]).toBe(text);
      // The cell keeps a block of its own, so the result stays a valid document.
      dispatched[0].doc.check();
    }
  });

  it('reads the column of the selected cell and the header row of its table', () => {
    const { editor } = recordingEditor(tableState(7));

    expect(anchorCellColumn(editor)).toBe(1);
    expect(isHeaderRow(editor)).toBe(true);
  });
});

const painterSchema = getSchema([
  StarterKit.configure({ paragraph: false, heading: false }),
  ParagraphWithLayout,
  HeadingWithLayout,
  TextStyle,
]);

const painterDoc = painterSchema.nodeFromJSON({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      attrs: { textAlign: 'center', lineHeight: 1.5 },
      content: [
        {
          type: 'text',
          marks: [{ type: 'textStyle', attrs: { fontFamily: 'Georgia', fontSize: 14, color: '#ff0000' } }],
          text: 'source',
        },
      ],
    },
    { type: 'paragraph', content: [{ type: 'text', text: 'target' }] },
  ],
});

/** The state with the given range of the painter document selected. */
function painterState(from: number, to: number): EditorState {
  return EditorState.create({
    schema: painterSchema,
    doc: painterDoc,
    selection: TextSelection.create(painterDoc, from, to),
  });
}

describe('Format Painter', () => {
  it('captures the character and the paragraph format of the selection', () => {
    const { editor } = recordingEditor(painterState(1, 7));

    expect(captureFormat(editor)).toEqual({
      textStyle: { fontFamily: 'Georgia', fontSize: 14, color: '#ff0000', backgroundColor: null },
      layout: { textAlign: 'center', lineHeight: 1.5 },
    });
  });

  it('captures the format a caret would type with', () => {
    const { editor } = recordingEditor(painterState(3, 3));

    expect(captureFormat(editor)?.textStyle.fontFamily).toBe('Georgia');
  });

  it('has nothing to paint on text without a format', () => {
    const { editor } = recordingEditor(painterState(9, 15));

    expect(captureFormat(editor)).toBeNull();
    expect(hasCapturedFormat(null)).toBe(false);
  });

  it('paints the captured format onto another selection', () => {
    const captured = captureFormat(recordingEditor(painterState(1, 7)).editor);
    const { editor, dispatched } = recordingEditor(painterState(9, 15));

    expect(captured).not.toBeNull();
    expect(applyFormat(editor, captured!)).toBe(true);

    const painted = dispatched[0].doc;
    const target = painted.child(1);
    expect(target.attrs.textAlign).toBe('center');
    expect(target.attrs.lineHeight).toBe(1.5);
    expect(target.firstChild?.marks[0]?.attrs).toEqual({
      fontFamily: 'Georgia',
      fontSize: 14,
      color: '#ff0000',
      backgroundColor: null,
    });
  });

  it('refuses to paint a format that carries nothing', () => {
    const { editor, dispatched } = recordingEditor(painterState(9, 15));

    expect(applyFormat(editor, { textStyle: {}, layout: {} })).toBe(false);
    expect(dispatched).toHaveLength(0);
  });
});
