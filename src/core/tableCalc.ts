/**
 * Table Calculations: sorting and formulas (SUM, AVERAGE, COUNT, MIN, MAX ABOVE).
 */

import type { Editor } from '@tiptap/react';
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

/** Get all cells in a column above the given cell (excluding header). */
function getCellsAbove(editor: Editor, colIndex: number, rowIndex: number): string[] {
  const values: string[] = [];
  const { state } = editor;
  const { doc } = state;

  doc.descendants((node, pos) => {
    if (node.type.name === 'table') {
      const rows = node.content?.content ?? [];
      for (let r = 1; r < rowIndex && r < rows.length; r++) { // Start at 1 to skip header
        const row = rows[r];
        const cell = row.content?.content?.[colIndex];
        if (cell) {
          const text = cell.textContent ?? '';
          values.push(text);
        }
      }
      return false; // Don't descend further
    }
    return true;
  });

  return values;
}

/** Apply a formula to the selected cell. */
export function applyFormula(editor: Editor, formula: FormulaType): boolean {
  const { state } = editor;
  const selection = state.selection;

  if (!(selection instanceof CellSelection)) return false;
  if (selection.$anchorCell.pos === selection.$headCell.pos) {
    // Single cell selected
    const cell = selection.$anchorCell.nodeAfter;
    if (!cell) return false;

    // Find column and row index
    let colIndex = -1;
    let rowIndex = -1;
    let tableNode: any = null;

    state.doc.descendants((node, pos) => {
      if (node.type.name === 'table') {
        const rows = node.content?.content ?? [];
        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          const cells = row.content?.content ?? [];
          for (let c = 0; c < cells.length; c++) {
            if (cells[c] === cell) {
              colIndex = c;
              rowIndex = r;
              tableNode = node;
              return false;
            }
          }
        }
      }
      return true;
    });

    if (colIndex === -1 || rowIndex === -1) return false;

    // Get values from above
    const values = getCellsAbove(editor, colIndex, rowIndex);
    const numbers = values.map(parseCellValue).filter((v): v is number => v !== null);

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

    // Update cell content
    const tr = state.tr;
    const cellPos = selection.$anchorCell.pos;
    tr.delete(cellPos + 1, cellPos + 1 + cell.nodeSize - 2);
    tr.insertText(resultText, cellPos + 1);
    editor.view.dispatch(tr);

    return true;
  }

  return false;
}

/** Sort table by column. */
export function sortTable(editor: Editor, columnIndex: number, direction: SortDirection): boolean {
  const { state } = editor;
  const { doc } = state;

  let tableNode: any = null;
  let tablePos = -1;
  let rows: any[] = [];
  let headerRow: any = null;

  doc.descendants((node, pos) => {
    if (node.type.name === 'table') {
      tableNode = node;
      tablePos = pos;
      rows = node.content?.content ?? [];
      if (rows.length > 0) {
        headerRow = rows[0]; // Assume first row is header
      }
      return false;
    }
    return true;
  });

  if (!tableNode || rows.length <= 1) return false;

  // Extract data rows (skip header)
  const dataRows = rows.slice(1).map((row, idx) => {
    const cells = row.content?.content ?? [];
    const cell = cells[columnIndex];
    const text = cell?.textContent ?? '';
    return { row, index: idx, text, sortValue: parseCellValue(text) ?? text };
  });

  // Sort
  dataRows.sort((a, b) => {
    const aVal = a.sortValue;
    const bVal = b.sortValue;

    if (typeof aVal === 'number' && typeof bVal === 'number') {
      return direction === 'asc' ? aVal - bVal : bVal - aVal;
    }
    return direction === 'asc'
      ? String(aVal).localeCompare(String(bVal))
      : String(bVal).localeCompare(String(aVal));
  });

  // Rebuild table with sorted rows
  const tr = state.tr;
  const newRows = [headerRow, ...dataRows.map((d) => d.row)];
  const newTable = tableNode.type.create(tableNode.attrs, newRows);

  tr.replace(tablePos + 1, tablePos + 1 + tableNode.nodeSize - 2, newTable);
  editor.view.dispatch(tr);

  return true;
}

/** Check if first row is header row. */
export function isHeaderRow(editor: Editor): boolean {
  const { state } = editor;
  const { selection } = state;

  for (let depth = selection.$from.depth; depth > 0; depth--) {
    const node = selection.$from.node(depth);
    if (node.type.name === 'table') {
      const firstRow = node.firstChild;
      if (firstRow) {
        const cells = firstRow.content?.content ?? [];
        return cells.every((cell: any) => cell.type.name === 'tableHeader');
      }
    }
  }
  return false;
}