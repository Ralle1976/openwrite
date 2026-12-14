/**
 * A page of a table that runs over more than one page.
 *
 * The slice is a table of its own: it opens with the header row of the table,
 * and a row that a cell of an earlier row covers gets an empty stand-in cell
 * with the look of that cell, so the row keeps its columns. No cell of the
 * slice reaches past its last row.
 */
import type { HtmlAttribute } from './htmlTagReader';
import {
  isHeaderHtmlRow,
  tableRowsWeight,
  type HtmlTableCell,
  type HtmlTableRow,
  type HtmlTable,
} from './tableRows';

/** A cell that reaches into the rows below it. */
interface Span {
  tag: 'th' | 'td';
  colspan: number;
  /** The row the cell sits in. */
  origin: number;
  /** Rows from the row in question on that the cell still covers, that row included. */
  remaining: number;
  attrs: HtmlAttribute[];
}

/** For each row, the cells that reach into it from the rows above it, by the column they start in. */
function coverage(rows: HtmlTableRow[]): Map<number, Span>[] {
  const open = new Map<number, Span>();
  return rows.map((row, index) => {
    // Where a cell starts follows the columns that cells above it cover.
    let column = 0;
    const opened: [number, Span][] = [];
    for (const cell of row.cells) {
      for (let cover = open.get(column); cover; cover = open.get(column)) column += cover.colspan;
      if (cell.rowspan > 1) {
        opened.push([
          column,
          { tag: cell.tag, colspan: cell.colspan, origin: index, remaining: cell.rowspan - 1, attrs: cell.attrs },
        ]);
      }
      column += cell.colspan;
    }

    const covered = new Map<number, Span>();
    for (const [at, span] of open) covered.set(at, { ...span });
    for (const [at, span] of open) {
      span.remaining -= 1;
      if (span.remaining === 0) open.delete(at);
    }
    for (const [at, span] of opened) open.set(at, span);
    return covered;
  });
}

/** The rows a slice repeats in front of its own rows: the header row of the table. */
function headerLead(table: HtmlTable, from: number): 0 | 1 {
  return from > 0 && isHeaderHtmlRow(table.rows[0]) ? 1 : 0;
}

/** An attribute as written again; a bare attribute stays bare. */
function attributeText(attr: HtmlAttribute): string {
  if (!attr.hasValue) return ` ${attr.name}`;
  const quote = attr.raw.includes('"') ? "'" : '"';
  return ` ${attr.name}=${quote}${attr.raw}${quote}`;
}

/** The start tag of a cell with another row span; every other attribute stays as it was. */
function openTagWith(cell: HtmlTableCell, rowspan: number): string {
  const attrs = cell.attrs.filter((attr) => attr.name !== 'rowspan').map(attributeText).join('');
  return `<${cell.tag}${attrs} rowspan="${rowspan}">`;
}

function clampedCell(cell: HtmlTableCell, rowspan: number): string {
  return rowspan === cell.rowspan ? cell.html : openTagWith(cell, rowspan) + cell.html.slice(cell.openTag.length);
}

/** A row whose cells get another row span; a row that needs no change comes back as it was. */
function withRowspans(row: HtmlTableRow, rowspanOf: (cell: HtmlTableCell) => number): string {
  if (row.cells.every((cell) => rowspanOf(cell) === cell.rowspan)) return row.html;
  return row.openTag + row.cells.map((cell) => clampedCell(cell, rowspanOf(cell))).join('') + row.tail;
}

/** An empty cell that stands in for a cell of a row above the page, with the look of that cell. */
function standIn(span: Span, rowspan: number): string {
  const look = span.attrs
    .filter((attr) => attr.name === 'style' || (attr.name.startsWith('data-') && attr.name !== 'data-colwidth'))
    .map(attributeText)
    .join('');
  return `<${span.tag}${look} colspan="${span.colspan}" rowspan="${rowspan}"></${span.tag}>`;
}

/**
 * A row of the slice. A column that a cell of a row above the page covers gets
 * a stand-in; a column that a cell of the repeated header row covers needs
 * none, because that cell is there and reaches down to this row.
 */
function sliceRow(row: HtmlTableRow, index: number, to: number, repeat: boolean, covered: Map<number, Span>): string {
  const cells: string[] = [];
  let changed = false;
  let column = 0;

  const coverColumns = (): void => {
    for (let span = covered.get(column); span; span = covered.get(column)) {
      column += span.colspan;
      if (repeat && span.origin === 0) continue;
      cells.push(standIn(span, Math.min(span.remaining, to - index)));
      changed = true;
    }
  };

  for (const cell of row.cells) {
    coverColumns();
    const rowspan = Math.min(cell.rowspan, to - index);
    changed ||= rowspan !== cell.rowspan;
    cells.push(clampedCell(cell, rowspan));
    column += cell.colspan;
  }
  coverColumns();

  return changed ? row.openTag + cells.join('') + row.tail : row.html;
}

/**
 * The rows `[from, from + count)` of a table as a table of its own.
 *
 * When the table has a header row, every slice but the first opens with it
 * again, and its cells cover the rows they covered in the table, as far as
 * the slice reaches.
 */
export function sliceTableRows(table: HtmlTable, from: number, count: number): string {
  const to = Math.min(table.rows.length, from + count);
  const header = table.rows[0];
  const repeat = headerLead(table, from) === 1;
  const covered = coverage(table.rows);
  const parts = [table.head];
  let group: HtmlTableRow['group'] = '';

  const openGroup = (name: HtmlTableRow['group']): void => {
    if (name === group) return;
    if (group) parts.push(`</${group}>`);
    group = name;
    if (group) parts.push(`<${group}>`);
  };

  if (repeat) {
    openGroup(header.group);
    parts.push(withRowspans(header, (cell) => 1 + Math.max(0, Math.min(cell.rowspan, to) - from)));
  }
  for (let index = from; index < to; index += 1) {
    const row = table.rows[index];
    openGroup(row.group);
    parts.push(sliceRow(row, index, to, repeat, covered[index]));
  }
  if (group) parts.push(`</${group}>`);
  parts.push('</table>');
  return parts.join('');
}

/**
 * What a slice of `count` rows takes of a page: the rows, the header row it
 * repeats and the notes its rows bring (`rowNote`, per row of the table).
 */
export function tableSliceWeight(table: HtmlTable, from: number, count: number, rowNote: number[]): number {
  const lead = headerLead(table, from);
  let notes = lead * rowNote[0];
  for (let index = from; index < from + count; index += 1) notes += rowNote[index] ?? 0;
  return tableRowsWeight(count + lead) + notes;
}

/**
 * How many rows of the table, from row `from`, fit into the `budget` a page
 * has left. Zero when the page has no room for the slice the rows would need.
 */
export function fittingRowCount(table: HtmlTable, from: number, budget: number, rowNote: number[]): number {
  let count = 0;
  while (from + count < table.rows.length && tableSliceWeight(table, from, count + 1, rowNote) <= budget) {
    count += 1;
  }
  return count;
}
