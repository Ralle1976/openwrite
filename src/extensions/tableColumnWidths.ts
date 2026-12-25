/**
 * The proportions of the columns of a table.
 *
 * The editor keeps the width of a resized column in pixels. The columns the
 * writer did not resize have no width in the model — the browser shares what
 * is left of the table between them. A file has no browser, so the
 * proportions are read from the editor and stored on the table; the export
 * scales them onto the width of the page.
 *
 * Beside the proportions, a table can carry absolute column widths in
 * millimetres. Both models never mix: a width set in millimetres converts the
 * table to that model, and a width changed by hand converts it back.
 */
import { Extension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { TipTapNode } from '../types/document';
import { mmModelIntact, tableColumnWidthsMm } from '../core/tableGrid';
import {
  COLUMN_WIDTHS_MM_ATTR,
  COLUMN_WIDTHS_PX_ATTR,
  dropColumnWidthsMm,
} from '../core/tableColumnWidthsMm';

/** The attribute that carries the proportions of the columns, in percent. */
export const COLUMN_SHARES_ATTR = 'colWidths';

/** The tables of a document, with the position they stand at. */
function tablesOf(doc: ProseMirrorNode): { node: ProseMirrorNode; pos: number }[] {
  const tables: { node: ProseMirrorNode; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'table') tables.push({ node, pos });
    return true;
  });
  return tables;
}

/** The table element the editor shows for the table at `pos`. */
export function tableElement(view: EditorView, pos: number): HTMLElement | null {
  const dom = view.nodeDOM(pos);
  if (dom instanceof HTMLElement) {
    const table = dom.tagName === 'TABLE' ? dom : dom.querySelector('table');
    if (table) return table;
  }
  // The node view of the table may not be the element itself.
  const { node } = view.domAtPos(pos + 2);
  let element = node instanceof HTMLElement ? node : node.parentElement;
  while (element) {
    if (element.tagName === 'TABLE') return element;
    element = element.parentElement;
  }
  return null;
}

/**
 * A table node of the editor, read through the JSON shape the grid helpers use.
 *
 * The helpers index the cells of a row as an array. The children of a
 * ProseMirror node are a fragment, which has neither a length nor an index,
 * so every row is rebuilt around its cells as an array.
 */
export function asTableNode(node: ProseMirrorNode): TipTapNode {
  const rows: TipTapNode[] = [];
  node.forEach((row) => {
    const cells: ProseMirrorNode[] = [];
    row.forEach((cell) => cells.push(cell));
    rows.push({
      type: row.type.name,
      attrs: row.attrs as Record<string, unknown>,
      content: cells as unknown as TipTapNode[],
    });
  });
  return { type: 'table', attrs: node.attrs as Record<string, unknown>, content: rows };
}

/** A table whose columns the writer has resized. */
function hasResizedColumn(node: ProseMirrorNode): boolean {
  let resized = false;
  node.descendants((child) => {
    if (resized) return false;
    if (child.type.name !== 'tableCell' && child.type.name !== 'tableHeader') return true;
    const colwidth = child.attrs.colwidth;
    if (Array.isArray(colwidth) && colwidth.some((value) => Number(value) > 0)) resized = true;
    return false;
  });
  return resized;
}

/** The attribute that tells the sheet which tables carry widths of their own. */
export const RESIZED_TABLE_ATTR = 'data-ow-resized';

/**
 * Mark the tables that carry widths.
 *
 * The sheet lays a table without widths out by its content and keeps the fixed
 * layout for a table the writer resized — the attribute is the only way the
 * stylesheet can tell the two apart.
 */
function syncResizedFlag(view: EditorView): void {
  for (const { node, pos } of tablesOf(view.state.doc)) {
    const table = tableElement(view, pos);
    if (!table) continue;
    if (hasResizedColumn(node)) table.setAttribute(RESIZED_TABLE_ATTR, 'true');
    else table.removeAttribute(RESIZED_TABLE_ATTR);
  }
}

/**
 * The shares of the columns of a table, as the editor shows them.
 *
 * The width of a column the writer resized is known; the width of the others
 * is what the browser gave them. Both together are the proportions of the
 * table.
 */
function measuredShares(table: HTMLElement, node: ProseMirrorNode): number[] | null {
  const row = table.querySelector('tr');
  const modelRow = node.firstChild;
  if (!row || !modelRow) return null;

  const cells = row.children;
  if (cells.length !== modelRow.childCount) return null;

  const widths: number[] = [];
  for (let index = 0; index < cells.length; index += 1) {
    const cell = cells[index];
    const modelCell = modelRow.child(index);
    const colspan = Math.max(1, Number(modelCell.attrs.colspan ?? 1));
    const known = Array.isArray(modelCell.attrs.colwidth)
      ? modelCell.attrs.colwidth.map((value) => Number(value))
      : [];
    const domWidth = cell.getBoundingClientRect().width;

    let knownSum = 0;
    let knownCount = 0;
    for (let column = 0; column < colspan; column += 1) {
      const value = known[column];
      if (Number.isFinite(value) && value > 0) {
        knownSum += value;
        knownCount += 1;
      }
    }
    // The browser shrinks the columns when their widths do not fit the table.
    const scale = knownSum > domWidth && knownSum > 0 ? domWidth / knownSum : 1;
    const unknown = colspan - knownCount;
    const share = unknown > 0 ? Math.max(0, domWidth - knownSum * scale) / unknown : 0;

    for (let column = 0; column < colspan; column += 1) {
      const value = known[column];
      widths.push(Number.isFinite(value) && value > 0 ? value * scale : share);
    }
  }

  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total <= 0) return null;

  const shares = widths.map((width) => Math.round((width / total) * 10000) / 100);
  // The rounding must not take a share from the table.
  const rounded = shares.reduce((sum, share) => sum + share, 0);
  const last = shares.length - 1;
  shares[last] = Math.round((shares[last] + (100 - rounded)) * 100) / 100;
  return shares;
}

/** The stored shares are the ones the editor shows. */
function sameShares(stored: unknown, shares: number[]): boolean {
  if (!Array.isArray(stored) || stored.length !== shares.length) return false;
  return stored.every((value, index) => Math.abs(Number(value) - shares[index]) < 0.05);
}

/** Write the proportions of every resized table into the document. */
function syncColumnShares(view: EditorView): void {
  const tables = tablesOf(view.state.doc);
  if (tables.length === 0) return;

  const tr = view.state.tr;
  let changed = false;
  for (const { node, pos } of tables) {
    // A table nobody resized keeps the width it had.
    if (!hasResizedColumn(node)) continue;
    const table = tableElement(view, pos);
    const shares = table ? measuredShares(table, node) : null;
    if (!shares || sameShares(node.attrs[COLUMN_SHARES_ATTR], shares)) continue;
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, [COLUMN_SHARES_ATTR]: shares });
    changed = true;
  }
  if (changed) view.dispatch(tr);
}

/**
 * Remembers how wide the columns of a resized table are.
 *
 * The attribute is written into the document, so the proportions survive the
 * session and travel with the file the writer exports.
 */
export const TableColumnShares = Extension.create({
  name: 'tableColumnShares',

  addGlobalAttributes() {
    return [
      {
        types: ['table'],
        attributes: {
          [COLUMN_SHARES_ATTR]: {
            default: null,
            // The attribute carries the proportions of the columns; the editor
            // draws them itself and the file writers read them from the model.
            parseHTML: () => null,
            renderHTML: () => ({}),
          },
          [COLUMN_WIDTHS_MM_ATTR]: {
            default: null,
            // The millimetre model travels through the export channels, not
            // through the HTML of the editor.
            parseHTML: () => null,
            renderHTML: () => ({}),
          },
          [COLUMN_WIDTHS_PX_ATTR]: {
            default: null,
            // The pixel mirror is the editor-side witness of the millimetre
            // model; a file never carries it.
            parseHTML: () => null,
            renderHTML: () => ({}),
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('tableColumnShares'),
        view: (view) => {
          let pending = false;
          const sync = () => {
            if (pending) return;
            pending = true;
            // The widths of the table are only known once the editor has
            // drawn it.
            setTimeout(() => {
              pending = false;
              if (view.isDestroyed) return;
              syncColumnShares(view);
              syncResizedFlag(view);
            }, 0);
          };
          sync();
          return { update: sync };
        },
      }),
      new Plugin({
        key: new PluginKey('tableColumnWidthsMm'),
        // A width changed by hand converts the table back to the proportional
        // model. The rule looks at the current state only, so undo and redo
        // restore the attributes of a table together or not at all.
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          const tr = newState.tr;
          let changed = false;
          for (const { node, pos } of tablesOf(newState.doc)) {
            const tableNode = asTableNode(node);
            if (!tableColumnWidthsMm(tableNode)) continue;
            if (mmModelIntact(tableNode)) continue;
            dropColumnWidthsMm(tr, node, pos);
            changed = true;
          }
          return changed ? tr : null;
        },
      }),
    ];
  },
});
