/**
 * Table Calculations: sorting and formulas (SUM, AVERAGE, COUNT, MIN, MAX ABOVE).
 */

import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { CellSelection } from '@tiptap/pm/tables';

/** Sort direction. */
export type SortDirection = 'asc' | 'desc';

/** Supported formulas. */
export type FormulaType = 'SUM' | 'AVERAGE' | 'COUNT' | 'MIN' | 'MAX';

/** Parse cell content to number. */
function parseCellValue(text: string): number | null {
  const cleaned = text.replace(/[^\d.,\-]/g, '').replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

function rowsOf(table: ProseMirrorNode): ProseMirrorNode[] {
  return [...(table.content?.content ?? [])];
}

function cellsOf(row: ProseMirrorNode | undefined): ProseMirrorNode[] {
  return [...(row?.content?.content ?? [])];
}

/** The table the selection sits in, with the position it starts at. */
function tableAtSelection(editor: Editor): { node: ProseMirrorNode; pos: number } | null {
  const { selection } = editor.state;
  // A cell selection resolves before its anchor cell, which is the position
  // inside the row the caret of a text selection would be in.
  const $pos = selection instanceof CellSelection ? selection.$anchorCell : selection.$from;
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    if (node.type.name === 'table') return { node, pos: $pos.before(depth) };
  }
  return null;
}

/** The column the anchor cell of a cell selection sits in. */
export function anchorCellColumn(editor: Editor): number {
  const { selection } = editor.state;
  if (!(selection instanceof CellSelection)) return 0;

  const table = tableAtSelection(editor);
  const cell = selection.$anchorCell.nodeAfter;
  if (!table || !cell) return 0;

  for (const row of rowsOf(table.node)) {
    const index = cellsOf(row).findIndex((candidate) => candidate === cell);
    if (index !== -1) return index;
  }
  return 0;
}

/** Apply a formula to the selected cell. */
export function applyFormula(editor: Editor, formula: FormulaType): boolean {
  const { state } = editor;
  const selection = state.selection;

  if (!(selection instanceof CellSelection)) return false;
  // A formula belongs to one cell, so a selection of several cells has none.
  if (selection.$anchorCell.pos !== selection.$headCell.pos) return false;

  const cell = selection.$anchorCell.nodeAfter;
  const table = tableAtSelection(editor);
  if (!cell || !table) return false;

  const rows = rowsOf(table.node);
  let rowIndex = -1;
  let colIndex = -1;
  for (let r = 0; r < rows.length; r++) {
    const index = cellsOf(rows[r]).findIndex((candidate) => candidate === cell);
    if (index !== -1) {
      rowIndex = r;
      colIndex = index;
      break;
    }
  }
  if (rowIndex === -1 || colIndex === -1) return false;

  // The header row is never part of a formula.
  const numbers = rows
    .slice(1, rowIndex)
    .map((row) => parseCellValue(cellsOf(row)[colIndex]?.textContent ?? ''))
    .filter((value): value is number => value !== null);
  if (numbers.length === 0) return false;

  let result: number;
  switch (formula) {
    case 'SUM':
      result = numbers.reduce((a, b) => a + b, 0);
      break;
    case 'AVERAGE':
      result = numbers.reduce((a, b) => a + b, 0) / numbers.length;
      break;
    case 'COUNT':
      result = numbers.length;
      break;
    case 'MIN':
      result = Math.min(...numbers);
      break;
    case 'MAX':
      result = Math.max(...numbers);
      break;
    default:
      return false;
  }

  // Format result
  const resultText = Number.isInteger(result) ? String(result) : result.toFixed(2);

  // The cell keeps a block of its own: the result replaces the content of the
  // cell, which sits one position behind its start.
  const cellPos = selection.$anchorCell.pos;
  const paragraph = state.schema.nodes.paragraph.create(null, state.schema.text(resultText));
  const tr = state.tr.replaceWith(cellPos + 1, cellPos + cell.nodeSize - 1, paragraph);
  editor.view.dispatch(tr);

  return true;
}

/** Sort table by column. */
export function sortTable(editor: Editor, columnIndex: number, direction: SortDirection): boolean {
  const { state } = editor;
  const table = tableAtSelection(editor);
  if (!table) return false;

  const rows = rowsOf(table.node);
  if (rows.length <= 1) return false;

  // The first row is the header, so it keeps its place.
  const [headerRow, ...dataRows] = rows;
  const sortable = dataRows.map((row) => {
    const text = cellsOf(row)[columnIndex]?.textContent ?? '';
    return { row, sortValue: parseCellValue(text) ?? text };
  });

  sortable.sort((a, b) => {
    const aVal = a.sortValue;
    const bVal = b.sortValue;

    if (typeof aVal === 'number' && typeof bVal === 'number') {
      return direction === 'asc' ? aVal - bVal : bVal - aVal;
    }
    return direction === 'asc'
      ? String(aVal).localeCompare(String(bVal))
      : String(bVal).localeCompare(String(aVal));
  });

  const newTable = table.node.type.create(
    table.node.attrs,
    [headerRow, ...sortable.map((entry) => entry.row)],
  );
  // The whole table node is replaced, so no table ends up inside another.
  const tr = state.tr.replaceWith(table.pos, table.pos + table.node.nodeSize, newTable);
  editor.view.dispatch(tr);

  return true;
}

/** Check if first row is header row. */
export function isHeaderRow(editor: Editor): boolean {
  const table = tableAtSelection(editor);
  const firstRow = table?.node.firstChild;
  if (!firstRow) return false;
  return cellsOf(firstRow).every((cell) => cell.type.name === 'tableHeader');
}
