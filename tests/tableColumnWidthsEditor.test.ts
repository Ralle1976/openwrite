/**
 * The millimetre model of a table meets the editor the way ProseMirror holds
 * it: nodes whose children are fragments, and the table plugin of the editor,
 * which keeps the width of a column the same in every row.
 *
 * The grid helpers index the cells of a row as an array; a fragment read that
 * way threw inside the rule, and with the rule every keystroke of a document
 * that carries a table (`AT-F30`). A mirror written into the first row alone
 * was outvoted by the rows below it on the next change, and the rule gave the
 * table silently back to the proportional model (`AT-F30`, `AT-U27`).
 */
import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import TableRow from '@tiptap/extension-table-row';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import type { EditorState as State } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { mmModelIntact, tableColumnWidthsMm } from '../src/core/tableGrid';
import {
  COLUMN_WIDTHS_MM_ATTR,
  COLUMN_WIDTHS_PX_ATTR,
  writeColumnWidthsMm,
} from '../src/core/tableColumnWidthsMm';
import { ResizableTable } from '../src/extensions/resizableTable';
import { TableCell, TableHeader } from '../src/extensions/tableCell';
import { asTableNode, TableColumnShares } from '../src/extensions/tableColumnWidths';

const schema = getSchema([StarterKit, ResizableTable, TableRow, TableCell, TableHeader, TableColumnShares]);

/** The context an extension builds its plugins in; none of these reads the editor. */
const pluginContext = (name: string, options: object = {}) => ({
  name,
  options,
  storage: {},
  editor: undefined as unknown as Editor,
  type: schema.nodes.table,
  parent: undefined,
});

/**
 * The plugins of the table, in the order the editor builds them: the plugins
 * of the editor's table first, then the rule of the millimetre model, which
 * reads the state it is handed.
 */
const plugins = [
  ...(ResizableTable.config.addProseMirrorPlugins?.call(pluginContext('table', ResizableTable.options)) ??
    []),
  ...(TableColumnShares.config.addProseMirrorPlugins?.call(pluginContext('tableColumnShares')) ??
    []),
];

const MODEL = { [COLUMN_WIDTHS_MM_ATTR]: [40, 60], [COLUMN_WIDTHS_PX_ATTR]: [151, 227] };

/** A document of one paragraph and a table; every row is a list of its cells. */
function documentWith(
  tableAttrs: Record<string, unknown>,
  rows: Record<string, unknown>[][],
): { doc: ProseMirrorNode; table: number; firstCell: number } {
  const doc = schema.nodeFromJSON({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Before the table' }] },
      {
        type: 'table',
        attrs: tableAttrs,
        content: rows.map((cells) => ({
          type: 'tableRow',
          content: cells.map((attrs) => ({
            type: 'tableCell',
            ...(Object.keys(attrs).length > 0 ? { attrs } : {}),
            content: [{ type: 'paragraph' }],
          })),
        })),
      },
    ],
  });
  // The paragraph opens the document; the table and its first row each take a position.
  const table = doc.firstChild!.nodeSize;
  return { doc, table, firstCell: table + 2 };
}

const stateWith = (doc: ProseMirrorNode) =>
  EditorState.create({ schema, doc, plugins, selection: TextSelection.create(doc, 3) });

/** The widths of every cell of a table, row by row. */
const colwidthsOf = (table: ProseMirrorNode): number[][][] => {
  const rows: number[][][] = [];
  table.forEach((row) => {
    const cells: number[][] = [];
    row.forEach((cell) => cells.push(cell.attrs.colwidth));
    rows.push(cells);
  });
  return rows;
};

describe('the millimetre model reads a table the way the editor holds it', () => {
  it('reads the model through the cells of a ProseMirror table', () => {
    const { doc, table } = documentWith(MODEL, [[{ colwidth: [151] }, { colwidth: [227] }]]);
    const model = asTableNode(doc.nodeAt(table)!);

    expect(tableColumnWidthsMm(model)).toEqual([40, 60]);
    expect(mmModelIntact(model)).toBe(true);
  });

  it('keeps every change of a document that carries a table', () => {
    const { doc } = documentWith({}, [[{}, {}]]);

    const state = stateWith(doc);
    const typed = state.apply(state.tr.insertText('x', 3));

    expect(typed.doc.firstChild?.textContent).toBe('Bexfore the table');
    expect(typed.doc.childCount).toBe(2);
  });

  it('gives the millimetre model back when the first row no longer mirrors it', () => {
    const { doc, table, firstCell } = documentWith(MODEL, [
      [{ colwidth: [151] }, { colwidth: [227] }],
    ]);
    const state = stateWith(doc);

    const resized = state.apply(state.tr.setNodeMarkup(firstCell, undefined, { colwidth: [120] }));
    const after = resized.doc.nodeAt(table)!;

    expect(after.attrs[COLUMN_WIDTHS_MM_ATTR]).toBeNull();
    expect(after.attrs[COLUMN_WIDTHS_PX_ATTR]).toBeNull();
    // The width the writer set by hand stays.
    expect(after.firstChild?.firstChild?.attrs.colwidth).toEqual([120]);
  });
});

describe('a width set in millimetres holds through the plugins of the table', () => {
  const PX_PER_MM = 96 / 25.4;

  /** The state after the width control wrote the widths of the columns. */
  const widthsSet = (state: State, table: number, mm: number[]): State => {
    const tr = state.tr;
    writeColumnWidthsMm(tr, state.doc.nodeAt(table)!, table + 1, mm, PX_PER_MM);
    return state.apply(tr);
  };

  it('carries the mirror in every row and keeps the model when a width is set again', () => {
    const { doc, table } = documentWith({}, [[{}, {}], [{}, {}], [{}, {}]]);
    const first = widthsSet(stateWith(doc), table, [40, 60]);

    expect(first.doc.nodeAt(table)!.attrs[COLUMN_WIDTHS_MM_ATTR]).toEqual([40, 60]);
    expect(colwidthsOf(first.doc.nodeAt(table)!)).toEqual([
      [[151], [227]],
      [[151], [227]],
      [[151], [227]],
    ]);

    // The control commits once on Enter and once more when its field blurs.
    const second = widthsSet(first, table, [50, 50]);
    const after = second.doc.nodeAt(table)!;

    expect(after.attrs[COLUMN_WIDTHS_MM_ATTR]).toEqual([50, 50]);
    expect(after.attrs[COLUMN_WIDTHS_PX_ATTR]).toEqual([189, 189]);
    expect(colwidthsOf(after)).toEqual([
      [[189], [189]],
      [[189], [189]],
      [[189], [189]],
    ]);
    expect(mmModelIntact(asTableNode(after))).toBe(true);
  });

  it('gives a cell that spans columns the widths of all of them', () => {
    // A cell that spans two columns and a plain one: three grid columns.
    const { doc, table } = documentWith({}, [[{ colspan: 2 }, {}]]);

    const after = widthsSet(stateWith(doc), table, [40, 60, 60]).doc.nodeAt(table)!;

    expect(colwidthsOf(after)).toEqual([[[151, 227], [227]]]);
    expect(mmModelIntact(asTableNode(after))).toBe(true);
  });
});
