import type { TipTapNode } from '../types/document';

/**
 * Whether a row of these cell types is a header row: every cell of it is a
 * header cell.
 *
 * The `tableHeader` cell is the only source of the truth. A row that holds
 * one body cell is no header, whatever its position in the table.
 */
export function isHeaderCells(types: readonly string[]): boolean {
  return types.length > 0 && types.every((type) => type === 'tableHeader');
}

/** Whether the first row of a table is its header row. */
export function hasHeaderRow(rows: TipTapNode[] | undefined): boolean {
  return isHeaderCells((rows?.[0]?.content ?? []).map((cell) => cell.type));
}
