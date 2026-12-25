/**
 * Table Calculations: sorting and formulas (SUM, AVERAGE, COUNT, MIN, MAX ABOVE).
 *
 * Both work on the cell the caret stands in — the state the documentation
 * describes — as well as on the anchor cell of a cell selection.
 */
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { CellSelection } from '@tiptap/pm/tables';
import type { Locale } from '../i18n/types';

/** Sort direction. */
export type SortDirection = 'asc' | 'desc';

/** Supported formulas. */
export type FormulaType = 'SUM' | 'AVERAGE' | 'COUNT' | 'MIN' | 'MAX';

/** What a cell may carry beside its number: spaces and currency signs. */
const CELL_NOISE = /[\s\u00a0\u202f$€£¥]/g;

/** A number as a cell writes it: digits with grouping and a decimal mark. */
const CELL_NUMBER = /^([+-]?)(\d[\d.,]*)$/;

/**
 * The digits of a cell with the decimal mark of the locale read out.
 *
 * Both marks in one number: the one that stands last is the decimal mark.
 * One mark alone: a group of exactly three digits behind it is a thousands
 * separator unless the locale writes its decimals with that very mark.
 */
function normalizeSeparators(digits: string, locale: Locale): string | null {
  const dots = digits.split('.').length - 1;
  const commas = digits.split(',').length - 1;
  if (dots === 0 && commas === 0) return digits;

  let decimal: '.' | ',' | null = null;
  let group: '.' | ',' | null = null;
  if (dots > 0 && commas > 0) {
    decimal = digits.lastIndexOf('.') > digits.lastIndexOf(',') ? '.' : ',';
    group = decimal === '.' ? ',' : '.';
  } else {
    const mark = dots > 0 ? '.' : ',';
    const count = dots > 0 ? dots : commas;
    const localeDecimal = locale === 'de' ? ',' : '.';
    const grouped = new RegExp(`^\\d{1,3}(\\${mark}\\d{3})+$`).test(digits);
    if (count === 1 && (!grouped || mark === localeDecimal)) {
      decimal = mark;
    } else if (grouped) {
      group = mark;
    } else {
      return null;
    }
  }

  const withoutGroups = group ? digits.split(group).join('') : digits;
  if (!decimal) return withoutGroups;

  const parts = withoutGroups.split(decimal);
  if (parts.length !== 2 || parts[1].length === 0) return null;
  return `${parts[0]}.${parts[1]}`;
}

/**
 * The number a cell holds, or null when it holds none.
 *
 * A text with a letter in it (`Q1`), a date (`2024-03-01`) and a number with
 * a unit behind it (`10x`) are no numbers; `(5)` is the accounting way to
 * write `-5`.
 */
export function parseCellValue(text: string, locale: Locale = 'en'): number | null {
  let value = text.replace(CELL_NOISE, '');
  if (!value) return null;

  let sign = 1;
  const accounting = value.match(/^\((.*)\)$/);
  if (accounting) {
    sign = -1;
    value = accounting[1];
  }

  const match = value.match(CELL_NUMBER);
  if (!match) return null;
  if (match[1] === '-') sign = -sign;

  const normalized = normalizeSeparators(match[2], locale);
  if (normalized === null) return null;
  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) ? sign * num : null;
}

/** The result of a formula as the UI language writes a number. */
function formatResult(value: number, locale: Locale): string {
  const digits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat(locale === 'de' ? 'de-DE' : 'en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    // The German UI writes the thousands separator of a result; an English
    // result cell stays a plain decimal.
    useGrouping: locale === 'de',
  }).format(value);
}

function rowsOf(table: ProseMirrorNode): ProseMirrorNode[] {
  return [...(table.content?.content ?? [])];
}

function cellsOf(row: ProseMirrorNode | undefined): ProseMirrorNode[] {
  return [...(row?.content?.content ?? [])];
}

/** Whether the first row of the table is a header row. */
function firstRowIsHeader(table: ProseMirrorNode): boolean {
  const cells = cellsOf(table.firstChild ?? undefined);
  return cells.length > 0 && cells.every((cell) => cell.type.name === 'tableHeader');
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

/** The cell a command works on: the anchor cell of a selection, or the cell the caret stands in. */
interface CellTarget {
  table: ProseMirrorNode;
  cell: ProseMirrorNode;
  cellPos: number;
  rowIndex: number;
  colIndex: number;
}

function cellTarget(editor: Editor): CellTarget | null {
  const { selection } = editor.state;
  const cellSelection = selection instanceof CellSelection ? selection : null;
  const $pos = cellSelection ? cellSelection.$anchorCell : selection.$from;

  let tableDepth = -1;
  let cellDepth = -1;
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const name = $pos.node(depth).type.name;
    if (name === 'table') {
      tableDepth = depth;
      break;
    }
    if (cellDepth === -1 && (name === 'tableCell' || name === 'tableHeader')) cellDepth = depth;
  }
  if (tableDepth === -1) return null;

  const table = $pos.node(tableDepth);
  const cell = cellSelection
    ? cellSelection.$anchorCell.nodeAfter
    : cellDepth === -1
      ? null
      : $pos.node(cellDepth);
  const cellPos = cellSelection
    ? cellSelection.$anchorCell.pos
    : cellDepth === -1
      ? -1
      : $pos.before(cellDepth);
  if (!cell) return null;

  const rows = rowsOf(table);
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const colIndex = cellsOf(rows[rowIndex]).findIndex((candidate) => candidate === cell);
    if (colIndex !== -1) return { table, cell, cellPos, rowIndex, colIndex };
  }
  return null;
}

/** The column the caret or the anchor cell of a selection sits in. */
export function anchorCellColumn(editor: Editor): number {
  return cellTarget(editor)?.colIndex ?? 0;
}

/** Whether a formula has a cell to write into. */
export function canApplyFormula(editor: Editor): boolean {
  const { selection } = editor.state;
  // A formula belongs to one cell, so a selection of several cells has none.
  if (selection instanceof CellSelection && selection.$anchorCell.pos !== selection.$headCell.pos) {
    return false;
  }
  return cellTarget(editor) !== null;
}

/** Apply a formula to the cell the caret stands in. */
export function applyFormula(editor: Editor, formula: FormulaType, locale: Locale = 'en'): boolean {
  const { state } = editor;
  if (!canApplyFormula(editor)) return false;

  const target = cellTarget(editor);
  if (!target) return false;

  const rows = rowsOf(target.table);
  // A header row is never part of a formula; a table without one has no row
  // to skip.
  const first = firstRowIsHeader(target.table) ? 1 : 0;
  const numbers = rows
    .slice(first, target.rowIndex)
    .map((row) => parseCellValue(cellsOf(row)[target.colIndex]?.textContent ?? '', locale))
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

  // The cell keeps a block of its own: the result replaces the content of the
  // cell, which sits one position behind its start.
  const paragraph = state.schema.nodes.paragraph.create(
    null,
    state.schema.text(formatResult(result, locale)),
  );
  const tr = state.tr.replaceWith(
    target.cellPos + 1,
    target.cellPos + target.cell.nodeSize - 1,
    paragraph,
  );
  editor.view.dispatch(tr);

  return true;
}

/** Sort table by column. */
export function sortTable(
  editor: Editor,
  columnIndex: number,
  direction: SortDirection,
  locale: Locale = 'en',
): boolean {
  const { state } = editor;
  const table = tableAtSelection(editor);
  if (!table) return false;

  const rows = rowsOf(table.node);
  if (rows.length <= 1) return false;

  // A header row keeps its place; a table without one sorts every row.
  const headerRow = firstRowIsHeader(table.node) ? rows[0] : null;
  const dataRows = headerRow ? rows.slice(1) : rows;
  const sortable = dataRows.map((row) => {
    const text = cellsOf(row)[columnIndex]?.textContent ?? '';
    return { row, sortValue: parseCellValue(text, locale) ?? text };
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
    [...(headerRow ? [headerRow] : []), ...sortable.map((entry) => entry.row)],
  );
  // The whole table node is replaced, so no table ends up inside another.
  const tr = state.tr.replaceWith(table.pos, table.pos + table.node.nodeSize, newTable);
  editor.view.dispatch(tr);

  return true;
}

/** Check if first row is header row. */
export function isHeaderRow(editor: Editor): boolean {
  const table = tableAtSelection(editor);
  if (!table) return false;
  return firstRowIsHeader(table.node);
}
