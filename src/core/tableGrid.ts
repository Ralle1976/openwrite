/**
 * The grid of a table.
 *
 * A merged cell spans several columns and/or rows. The rows below a vertical
 * merge do not carry the covered cell any more, so the grid puts a
 * continuation placeholder back into the row at the column it belongs to.
 * Every format that writes tables — Word, OpenDocument, HTML and the PDF —
 * lays the cells out on this grid.
 */
import type { TipTapNode } from '../types/document';
import { parseSpanAttribute } from './tableCellStyle';

/** One cell of the table grid, including the placeholders a vertical merge needs. */
export interface TableGridCell {
  kind: 'origin' | 'continuation';
  node?: TipTapNode;
  colspan: number;
  rowspan: number;
}

/** Lay the table rows out on a grid. */
export function buildTableGrid(rows: TipTapNode[]): TableGridCell[][] {
  const grid: TableGridCell[][] = [];
  const carries: { col: number; span: number; remaining: number }[] = [];

  for (const rowNode of rows) {
    const cells = rowNode.content ?? [];
    const row: TableGridCell[] = [];
    let cellIndex = 0;
    let col = 0;

    while (true) {
      const cover = carries.find(
        (carry) => carry.remaining > 0 && col >= carry.col && col < carry.col + carry.span,
      );
      if (cover) {
        row.push({ kind: 'continuation', colspan: cover.span, rowspan: 1 });
        col += cover.span;
        cover.remaining -= 1;
        continue;
      }
      if (cellIndex >= cells.length) break;

      const node = cells[cellIndex];
      cellIndex += 1;
      const colspan = parseSpanAttribute(String(node.attrs?.colspan ?? ''), 1);
      const rowspan = parseSpanAttribute(String(node.attrs?.rowspan ?? ''), 1);
      row.push({ kind: 'origin', node, colspan, rowspan });
      if (rowspan > 1) {
        carries.push({ col, span: colspan, remaining: rowspan - 1 });
      }
      col += colspan;
    }

    grid.push(row);
  }

  return grid;
}

/** The number of grid columns the widest row needs. */
export function tableGridWidth(grid: TableGridCell[][]): number {
  return grid.reduce((widest, row) => {
    const columns = row.reduce((sum, cell) => sum + cell.colspan, 0);
    return Math.max(widest, columns);
  }, 0);
}

/**
 * The width of every column of a table, in the pixels the editor measured.
 *
 * A resized column is stored on the cells of the first row — the row the
 * table view reads to draw the column widths — as one number per column the
 * cell spans. A column the writer never resized has no width.
 */
export function tableColumnWidths(rows: TipTapNode[]): (number | null)[] {
  const first = rows[0];
  if (!first) return [];

  const widths: (number | null)[] = [];
  for (const cell of first.content ?? []) {
    const colspan = parseSpanAttribute(String(cell.attrs?.colspan ?? ''), 1);
    const colwidth = cell.attrs?.colwidth;
    for (let index = 0; index < colspan; index += 1) {
      const width = Array.isArray(colwidth) ? Number(colwidth[index]) : NaN;
      widths.push(Number.isFinite(width) && width > 0 ? width : null);
    }
  }

  return widths;
}

/**
 * The share every column of a table has, in percent.
 *
 * The proportions the editor shows are the ones the writer resized the table
 * to. A table nobody resized has no shares — it keeps the width it had.
 */
export function tableColumnShares(node: TipTapNode): number[] | null {
  const rows = node.content ?? [];
  const columns = tableGridWidth(buildTableGrid(rows));
  if (columns === 0) return null;

  const stored = node.attrs?.colWidths;
  if (
    Array.isArray(stored) &&
    stored.length === columns &&
    stored.every((value) => Number(value) > 0)
  ) {
    return stored.map((value) => Number(value) / 100);
  }

  // Without the measured proportions the widths of the model are all there is:
  // the resized columns keep their size, the others share it equally.
  const widths = tableColumnWidths(rows);
  if (widths.length !== columns) return null;
  const resized = widths.filter((width): width is number => width !== null);
  if (resized.length === 0) return null;

  const resizedSum = resized.reduce((sum, width) => sum + width, 0);
  const average = resizedSum / resized.length;
  const unknown = widths.length - resized.length;
  const total = resizedSum + unknown * average;
  if (total <= 0) return null;

  return widths.map((width) => (width ?? average) / total);
}

/**
 * The widths of the columns of a table, scaled to a total of `total`.
 *
 * The shares are the proportions of the table; every format scales them onto
 * the width it lays out.
 */
export function columnWidthsFor(node: TipTapNode, total: number): number[] | null {
  const shares = tableColumnShares(node);
  if (!shares) return null;
  return shares.map((share) => share * total);
}

/**
 * The widths of the columns of a table, rounded so that they fill the total.
 *
 * Every column is rounded on its own, and the rounding of one column must
 * not take a part of the table away from the others.
 */
export function roundedColumnWidths(node: TipTapNode, total: number): number[] | null {
  const widths = columnWidthsFor(node, total);
  if (!widths || widths.length === 0) return null;
  const rounded = widths.map((width) => Math.round(width));
  const last = rounded.length - 1;
  rounded[last] += Math.round(total) - rounded.reduce((sum, width) => sum + width, 0);
  return rounded;
}

/** An array of `columns` finite, positive widths, or null when it is not one. */
function positiveWidths(value: unknown, columns: number): number[] | null {
  if (!Array.isArray(value) || value.length !== columns) return null;
  const widths = value.map((entry) => Number(entry));
  return widths.every((width) => Number.isFinite(width) && width > 0) ? widths : null;
}

/** The number of grid columns a table needs. */
function gridColumns(node: TipTapNode): number {
  return tableGridWidth(buildTableGrid(node.content ?? []));
}

/**
 * The absolute widths of the columns of a table, in millimetres.
 *
 * This is the millimetre model: one width per grid column, and the table is as
 * wide as their sum instead of the width of the page. A table that carries no
 * valid model (a column came or went, a width is not readable) keeps the
 * proportional model.
 */
export function tableColumnWidthsMm(node: TipTapNode): number[] | null {
  const columns = gridColumns(node);
  if (columns === 0) return null;
  return positiveWidths(node.attrs?.colWidthsMm, columns);
}

/**
 * The widths the first row carries in pixels, one per grid column.
 *
 * The first row is the row the table view reads to draw the columns, so it is
 * the row every change of a width by hand lands on.
 */
export function firstRowColumnWidthsPx(node: TipTapNode): number[] | null {
  const columns = gridColumns(node);
  if (columns === 0) return null;
  return positiveWidths(tableColumnWidths(node.content ?? []), columns);
}

/**
 * The width of every grid column of a table, in millimetres.
 *
 * The millimetre model when the table carries one; otherwise the proportions
 * of the editor scaled onto `totalMm`; otherwise an equal split of `totalMm`.
 */
export function columnWidthsMm(node: TipTapNode, totalMm: number): number[] {
  const columns = gridColumns(node);
  if (columns === 0) return [];

  const model = tableColumnWidthsMm(node);
  if (model) return model;

  const shares = tableColumnShares(node);
  if (shares) return shares.map((share) => share * totalMm);

  return new Array<number>(columns).fill(totalMm / columns);
}

/**
 * Set a span of grid columns to a new width in millimetres.
 *
 * The spanned columns share the new width in proportion to the width each of
 * them has; a single column gets the width exactly.
 */
export function spanColumnWidthsMm(widths: number[], from: number, count: number, mm: number): number[] {
  const next = widths.slice();
  const last = Math.min(from + count, widths.length);
  if (from >= last) return next;

  const span = widths.slice(from, last).map((width) =>
    Number.isFinite(width) && width > 0 ? width : 0,
  );
  const spanWidth = span.reduce((sum, width) => sum + width, 0);
  for (let index = from; index < last; index += 1) {
    const share = spanWidth > 0 ? (mm * (span[index - from] ?? 0)) / spanWidth : mm / (last - from);
    // A tenth of a millimetre is further than any writer sees; the floor keeps
    // a proportional share from rounding a column away entirely.
    next[index] = Math.max(0.1, Math.round(share * 10) / 10);
  }
  return next;
}

/**
 * The pixel mirror of millimetre widths for a given scale of pixels per mm.
 *
 * The editor draws the columns of a table from the pixels of its first row, so
 * the millimetre model writes its mirror there and the table does not jump.
 */
export function mmColumnWidthsPx(widthsMm: number[], pxPerMm: number): number[] {
  return widthsMm.map((mm) => Math.max(1, Math.round(mm * pxPerMm)));
}

/**
 * True when the millimetre model of a table still matches its pixel mirror.
 *
 * The writer changes a width by hand on the first row — a drag of a resize
 * handle, a column that comes or goes, a cell that is split. When the pixels
 * no longer mirror the model, the table goes back to the proportional model.
 */
export function mmModelIntact(node: TipTapNode): boolean {
  const model = tableColumnWidthsMm(node);
  if (!model) return false;
  const mirror = positiveWidths(node.attrs?.colWidthsPx, model.length);
  if (!mirror) return false;
  const firstRow = firstRowColumnWidthsPx(node);
  if (!firstRow) return false;
  return firstRow.every((width, index) => width === mirror[index]);
}

