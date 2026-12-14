/**
 * The millimetre model of a table, as it is written into the document.
 *
 * The model is the widths in millimetres on the table. Beside it the table
 * carries a pixel mirror, and every cell carries the widths of its columns in
 * pixels — the form the table view of the editor draws the columns from. The
 * mirror is the witness of the model: as soon as the first row disagrees with
 * it, the table goes back to the proportional model.
 */
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { Transaction } from '@tiptap/pm/state';
import { TableMap } from '@tiptap/pm/tables';
import { mmColumnWidthsPx } from './tableGrid';
import { parseSpanAttribute } from './tableCellStyle';

/** The attribute that carries the absolute widths of the columns, in mm. */
export const COLUMN_WIDTHS_MM_ATTR = 'colWidthsMm';

/** The attribute that mirrors the millimetre widths in pixels on the table. */
export const COLUMN_WIDTHS_PX_ATTR = 'colWidthsPx';

/** Give a table back to the proportional model, inside a transaction. */
export function dropColumnWidthsMm(tr: Transaction, table: ProseMirrorNode, pos: number): void {
  tr.setNodeMarkup(pos, undefined, {
    ...table.attrs,
    [COLUMN_WIDTHS_MM_ATTR]: null,
    [COLUMN_WIDTHS_PX_ATTR]: null,
  });
}

/**
 * Write the millimetre model of a table and its pixel mirror into a transaction.
 *
 * `widthsMm` holds one width per grid column of the table; a cell that spans
 * columns carries the widths of all of them.
 *
 * The mirror goes into every cell of the table, not only into the first row.
 * The table plugin of the editor keeps the width of a column the same in every
 * row and settles a disagreement by vote: a first row set on its own is
 * outvoted by the rows below it on the next change, the mirror no longer holds,
 * and the rule of the editor gives the table back to the proportional model.
 */
export function writeColumnWidthsMm(
  tr: Transaction,
  table: ProseMirrorNode,
  tableStart: number,
  widthsMm: number[],
  pxPerMm: number,
): void {
  const mirror = mmColumnWidthsPx(widthsMm, pxPerMm);
  tr.setNodeMarkup(tableStart - 1, undefined, {
    ...table.attrs,
    [COLUMN_WIDTHS_MM_ATTR]: widthsMm,
    [COLUMN_WIDTHS_PX_ATTR]: mirror,
  });

  const map = TableMap.get(table);
  const written = new Set<number>();
  // The first slot a cell fills is its top left corner, so the column it
  // starts at is read from that slot.
  map.map.forEach((offset, slot) => {
    if (written.has(offset)) return;
    written.add(offset);
    const cell = table.nodeAt(offset);
    if (!cell) return;
    const left = slot % map.width;
    const span = Math.min(parseSpanAttribute(String(cell.attrs.colspan ?? ''), 1), map.width - left);
    tr.setNodeMarkup(tableStart + offset, undefined, {
      ...cell.attrs,
      colwidth: mirror.slice(left, left + span),
    });
  });
}
