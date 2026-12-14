/**
 * The width control of a column, in millimetres.
 *
 * The control works on the cell the caret is in and converts the table to the
 * millimetre model. Its pixels are the ones the page is laid out in: the page
 * is scaled to fit the window, and a scaled box would shrink every width by the
 * zoom once more.
 */
import type { Editor } from '@tiptap/react';
import type { EditorView } from '@tiptap/pm/view';
import { cellAround, TableMap } from '@tiptap/pm/tables';
import { columnWidthsMm, spanColumnWidthsMm, tableColumnWidthsMm } from '../core/tableGrid';
import {
  dropColumnWidthsMm,
  writeColumnWidthsMm,
} from '../core/tableColumnWidthsMm';
import { asTableNode, tableElement } from './tableColumnWidths';

/** The pixels a millimetre covers in a browser at its normal zoom. */
const PX_PER_MM = 96 / 25.4;

/** The width of a table in the pixels the page is laid out in. */
function tableWidthPx(view: EditorView, pos: number): number {
  return tableElement(view, pos)?.offsetWidth ?? 0;
}

/**
 * The width of the span of grid columns the caret's cell covers, in millimetres.
 */
export interface CaretColumnWidth {
  widthMm: number | null;
  /** The table carries the absolute millimetre model. */
  absolute: boolean;
}

/**
 * The width the width control opens with.
 *
 * Without the text width of the page, the width the browser gives the table is
 * the millimetre basis, so the control works even when it knows no page.
 */
export function caretColumnWidth(editor: Editor, textWidthMm?: number): CaretColumnWidth | null {
  const $cell = cellAround(editor.state.selection.$from);
  if (!$cell) return null;
  const table = $cell.node(-1);
  const tableStart = $cell.start(-1);
  const tableNode = asTableNode(table);

  let totalMm = textWidthMm;
  if (!totalMm || !Number.isFinite(totalMm) || totalMm <= 0) {
    totalMm = tableWidthPx(editor.view, tableStart - 1) / PX_PER_MM;
  }

  const widths = totalMm > 0 ? columnWidthsMm(tableNode, totalMm) : [];
  const rect = TableMap.get(table).findCell($cell.pos - tableStart);
  const span = widths.slice(rect.left, rect.right);
  const widthMm =
    span.length > 0 ? span.reduce((sum, width) => sum + width, 0) : null;
  return { widthMm, absolute: tableColumnWidthsMm(tableNode) !== null };
}

/**
 * Give the millimetre model of a table back to the proportional model.
 *
 * The pixels stay on the cells, so the columns keep the widths the editor
 * draws and nothing jumps; the view plugin measures the proportions from them.
 */
export function clearColumnWidthsMm(editor: Editor): boolean {
  const $cell = cellAround(editor.state.selection.$from);
  if (!$cell) return false;
  const tr = editor.state.tr;
  dropColumnWidthsMm(tr, $cell.node(-1), $cell.start(-1) - 1);
  editor.view.dispatch(tr);
  return true;
}

/**
 * Set the width of the span of grid columns the caret's cell covers, in
 * millimetres, and convert the table to the millimetre model.
 */
export function setColumnWidthMm(editor: Editor, mm: number, textWidthMm?: number): boolean {
  if (!Number.isFinite(mm) || mm < 1) return false;
  if (textWidthMm !== undefined && Number.isFinite(textWidthMm) && mm > textWidthMm) return false;

  const { state, view } = editor;
  const $cell = cellAround(state.selection.$from);
  if (!$cell) return false;
  const table = $cell.node(-1);
  const tableStart = $cell.start(-1);
  const tableNode = asTableNode(table);

  let totalMm = textWidthMm;
  if (!totalMm || !Number.isFinite(totalMm) || totalMm <= 0) {
    totalMm = tableWidthPx(view, tableStart - 1) / PX_PER_MM;
  }
  const current = totalMm > 0 ? columnWidthsMm(tableNode, totalMm) : [];
  if (current.length === 0) return false;

  // The pixels a millimetre covers here and now: the width the browser gives
  // the table stands for the millimetres the model says it has.
  const modelWidthMm = current.reduce((sum, width) => sum + width, 0);
  const pxPerMm =
    modelWidthMm > 0 ? tableWidthPx(view, tableStart - 1) / modelWidthMm : PX_PER_MM;

  const rect = TableMap.get(table).findCell($cell.pos - tableStart);
  const widthsMm = spanColumnWidthsMm(current, rect.left, rect.right - rect.left, mm);
  const tr = state.tr;
  writeColumnWidthsMm(tr, table, tableStart, widthsMm, pxPerMm);

  view.dispatch(tr);
  return true;
}
