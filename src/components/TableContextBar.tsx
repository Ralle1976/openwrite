import React, { useEffect, useReducer, useRef } from 'react';
import type { Editor } from '@tiptap/react';
import { CellSelection } from '@tiptap/pm/tables';
import {
  Columns3,
  Combine,
  Minus,
  Rows3,
  Split,
  TableProperties,
  Trash2,
  ArrowUpAZ,
  ArrowDownAZ,
  Sigma,
} from 'lucide-react';
import { TableAutoFormatMenu, TableBorderMenu, TableShadingMenu } from './TableCellStyleMenu';
import { TableWidthMenu } from './TableWidthMenu';
import { isHeaderCells } from '../core/tableHeader';
import { useI18n } from '../i18n/context';
import { anchorCellColumn, sortTable, applyFormula } from '../core/tableCalc';

export interface TableContextBarProps {
  editor: Editor | null;
  disabled?: boolean;
  /** The width of the text of the page in millimetres, when it is known. */
  textWidthMm?: number;
}

/** True when the selection covers more than one cell, so cells can be merged. */
export function hasCellSelection(editor: Editor): boolean {
  const selection = editor.state.selection;
  return selection instanceof CellSelection && selection.from !== selection.to;
}

/** Whether the first row of the table under the caret is a header row. */
export function caretTableHasHeaderRow(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const table = $from.node(depth);
    if (table.type.name !== 'table') continue;
    const cellTypes: string[] = [];
    table.firstChild?.forEach((cell) => {
      cellTypes.push(cell.type.name);
    });
    return isHeaderCells(cellTypes);
  }
  return false;
}

/**
 * Draw the bar again when the caret moves to another cell.
 *
 * The bar shows what the cell under the caret carries, so it has to follow
 * the selection — the page does not wait for a state change of the editor.
 */
function useEditorRefresh(editor: Editor | null): void {
  const [, refresh] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      if (editor.isActive('table')) refresh();
    };
    editor.on('selectionUpdate', update);
    editor.on('transaction', update);
    return () => {
      editor.off('selectionUpdate', update);
      editor.off('transaction', update);
    };
  }, [editor]);
}

/**
 * The floating table bar.
 *
 * It only appears while the caret is inside a table and carries the commands
 * that belong to a table — the same idea as the *Table Layout* tab of Word
 * and of LibreOffice Writer, instead of a row of buttons in the format ribbon.
 */
export const TableContextBar: React.FC<TableContextBarProps> = ({ editor, disabled, textWidthMm }) => {
  const { t } = useI18n();
  const barRef = useRef<HTMLDivElement>(null);
  useEditorRefresh(editor);

  const inTable = Boolean(editor && editor.isActive('table'));

  useEffect(() => {
    if (!editor || !inTable) return;
    const ensureCaretVisible = () => {
      requestAnimationFrame(() => {
        const bar = barRef.current;
        if (!bar || editor.isDestroyed) return;
        const { node } = editor.view.domAtPos(editor.state.selection.from);
        const el = node instanceof HTMLElement ? node : node.parentElement;
        const cell = el?.closest('td, th');
        const scrollEl = cell?.closest('.ow-canvas-scroll');
        if (!cell || !scrollEl) return;
        const cellRect = cell.getBoundingClientRect();
        const barRect = bar.getBoundingClientRect();
        const overlap = cellRect.bottom - (barRect.top - 6);
        if (overlap > 0) {
          scrollEl.scrollTop += overlap;
        }
      });
    };
    ensureCaretVisible();
    editor.on('selectionUpdate', ensureCaretVisible);
    return () => {
      editor.off('selectionUpdate', ensureCaretVisible);
    };
  }, [editor, inTable]);

  if (!editor || !inTable) return null;

  const canMerge = hasCellSelection(editor);
  const canSplit = editor.can().splitCell();
  const headerActive = caretTableHasHeaderRow(editor);
  const run = (action: () => void) => {
    action();
    editor.commands.focus();
  };

  return (
    <div ref={barRef} className="ow-table-bar" role="toolbar" aria-label={t('tableBar.ariaLabel')}>
      <div className="ow-table-bar-group">
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().addRowBefore().run())}
          title={t('tableBar.insertRowBefore')}
        >
          <Rows3 size={14} />
        </button>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().addRowAfter().run())}
          title={t('tableBar.insertRowAfter')}
        >
          <Rows3 size={14} className="ow-flip-y" />
        </button>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().addColumnBefore().run())}
          title={t('tableBar.insertColumnBefore')}
        >
          <Columns3 size={14} />
        </button>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().addColumnAfter().run())}
          title={t('tableBar.insertColumnAfter')}
        >
          <Columns3 size={14} className="ow-flip-x" />
        </button>
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-table-bar-group">
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled || !canMerge}
          onClick={() => run(() => editor.chain().focus().mergeCells().run())}
          title={t('tableBar.mergeCells')}
        >
          <Combine size={14} />
        </button>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled || !canSplit}
          onClick={() => run(() => editor.chain().focus().splitCell().run())}
          title={t('tableBar.splitCell')}
        >
          <Split size={14} />
        </button>
        <button
          type="button"
          className={`ow-tool-btn ${headerActive ? 'is-active' : ''}`}
          aria-pressed={headerActive}
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().toggleHeaderRow().run())}
          title={t('tableBar.toggleHeaderRow')}
        >
          <TableProperties size={14} />
        </button>
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-table-bar-group">
        <TableAutoFormatMenu editor={editor} disabled={disabled} />
        <TableShadingMenu editor={editor} disabled={disabled} />
        <TableBorderMenu editor={editor} disabled={disabled} />
        <TableWidthMenu editor={editor} disabled={disabled} textWidthMm={textWidthMm} />
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-table-bar-group">
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled}
          onClick={() => run(() => sortTable(editor, anchorCellColumn(editor), 'asc'))}
          title={t('tableBar.sortAsc')}
        >
          <ArrowUpAZ size={14} />
        </button>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={disabled}
          onClick={() => run(() => sortTable(editor, anchorCellColumn(editor), 'desc'))}
          title={t('tableBar.sortDesc')}
        >
          <ArrowDownAZ size={14} />
        </button>
        <div className="ow-tool-dropdown">
          <button
            type="button"
            className="ow-tool-btn"
            disabled={disabled}
            title={t('tableBar.formulaAria')}
            aria-label={t('tableBar.formulaAria')}
            aria-haspopup="true"
          >
            <Sigma size={14} />
          </button>
          <div className="ow-tool-dropdown-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => run(() => applyFormula(editor, 'SUM'))}
            >
              {t('tableBar.formulaSum')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => run(() => applyFormula(editor, 'AVERAGE'))}
            >
              {t('tableBar.formulaAvg')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => run(() => applyFormula(editor, 'COUNT'))}
            >
              {t('tableBar.formulaCount')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => run(() => applyFormula(editor, 'MIN'))}
            >
              {t('tableBar.formulaMin')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => run(() => applyFormula(editor, 'MAX'))}
            >
              {t('tableBar.formulaMax')}
            </button>
          </div>
        </div>
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-table-bar-group">
        <button
          type="button"
          className="ow-tool-btn ow-btn-danger-subtle"
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().deleteRow().run())}
          title={t('toolbar.deleteRowTitle')}
        >
          <span className="ow-icon-minus-badge">
            <Rows3 size={14} />
            <Minus size={8} />
          </span>
        </button>
        <button
          type="button"
          className="ow-tool-btn ow-btn-danger-subtle"
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().deleteColumn().run())}
          title={t('toolbar.deleteColumnTitle')}
        >
          <span className="ow-icon-minus-badge">
            <Columns3 size={14} />
            <Minus size={8} />
          </span>
        </button>
        <button
          type="button"
          className="ow-tool-btn ow-btn-danger-subtle"
          disabled={disabled}
          onClick={() => run(() => editor.chain().focus().deleteTable().run())}
          title={t('tableBar.deleteTable')}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
};
